// A chat person's seat in a meeting chat from the Chat screen (F18 design.md 3, 4.1; D099): the rights
// come from `outsideCallRefusal` with facts read fresh for each request; news goes to the live line and,
// while a call of the meeting runs, into the call too. Only the routes that ask for a meeting seat
// accept meeting chats; everything else keeps answering 404 for them.
import type { ChatEvent } from "@meetapp/contracts";
import { AppError } from "../../plugins/errors.ts";
import { broadcast, type ChatDeps } from "../chat/chat-access.ts";
import { CHAT_FILE_BYTES, type ChatSeat } from "../chat/chat-seat.ts";
import {
  canOutsideCall,
  outsideCallRefusal,
  type OutsideCallAction,
  type OutsideCallFacts,
  type OutsideCallRefusal,
} from "../chat/chat.permissions.ts";
import type { ChatsMeetingRepository, MeetingChatPlace } from "./chats-meeting.repository.ts";

export interface MeetingSeatDeps {
  meetingChat: ChatDeps;
  meetings: ChatsMeetingRepository;
  messages: {
    person: (userId: string) => Promise<{ name: string } | undefined>;
    allowGifs: (workspaceId: string) => Promise<boolean>;
  };
  requests: { allowsOutside: (workspaceId: string) => Promise<boolean> };
  publish: (conversationId: string, event: ChatEvent) => Promise<void>;
}

const REFUSALS: Record<Exclude<OutsideCallRefusal, "not_found">, () => AppError> = {
  chat_off: () => new AppError(403, "CHAT_OFF", "Chat is turned off for this meeting."),
  in_meeting_only: () => new AppError(403, "CHAT_IN_MEETING_ONLY", "Chat is limited to the meeting."),
  cancelled: () => new AppError(403, "CHAT_MEETING_CANCELLED", "This meeting was cancelled."),
  outside_off: () => new AppError(403, "CHAT_OUTSIDE_OFF", "Chat with people outside the workspace is turned off."),
};

/** The answer for a refused action: 404 for anyone who may not read (the chat isn't revealed, S1). */
export function refusalError(refusal: OutsideCallRefusal): AppError {
  return refusal === "not_found" ? new AppError(404, "NOT_FOUND", "Not found.") : REFUSALS[refusal]();
}

const factsFor = (place: MeetingChatPlace) => ({
  chatPerson: place.chatPerson,
  organizer: place.organizer,
  mode: place.chatMode,
  stopped: place.stopped,
  external: !place.member,
  callRunning: place.callId !== null,
  inCall: place.inCall,
});

async function factsOf(deps: MeetingSeatDeps, place: MeetingChatPlace): Promise<OutsideCallFacts> {
  return {
    ...factsFor(place),
    outsideOff: !place.member && !(await deps.requests.allowsOutside(place.workspaceId)),
  };
}

/**
 * The person's seat in this meeting chat if `action` is allowed, undefined when the conversation isn't
 * a meeting chat; otherwise the refusal as an error (404 or a 403 with the reason).
 */
export async function meetingSeat(
  deps: MeetingSeatDeps,
  userId: string,
  conversationId: string,
  action: OutsideCallAction,
): Promise<{ seat: ChatSeat; facts: OutsideCallFacts } | undefined> {
  const place = await deps.meetings.place(conversationId, userId);
  if (!place) return undefined;
  const facts = await factsOf(deps, place);
  const refusal = outsideCallRefusal(action, facts);
  if (refusal) throw refusalError(refusal);
  const me = await deps.messages.person(userId);
  const may = (other: OutsideCallAction) => () => Promise.resolve(canOutsideCall(other, facts));
  const seat: ChatSeat = {
    conversationId,
    workspaceId: place.workspaceId,
    meetingId: place.meetingId,
    callId: null,
    who: { attendanceId: null, userId },
    userId,
    name: me?.name ?? "",
    group: facts.external ? "external" : "member",
    limitKey: userId,
    allowGifs: await deps.messages.allowGifs(place.workspaceId),
    ownAnyTime: true,
    maxChatFileBytes: CHAT_FILE_BYTES,
    manager: facts.organizer,
    mayDeleteAny: may("deleteAny"),
    mayAttach: may("attach"),
    window: { from: null, until: null, untilSeq: null },
    deliver: async (event) => {
      await deps.publish(conversationId, event);
      // People in the running call see it in their Chat panel too (AC-F18-10).
      if (place.callId) await broadcast(deps.meetingChat, place.callId, event);
    },
  };
  return { seat, facts };
}

/** F18: the meeting's chat if this person may open (read) it now, else null (Calendar's Chat, AC-F18-01). */
export async function readableMeetingChat(
  meetings: ChatsMeetingRepository,
  userId: string,
  meetingId: string,
): Promise<string | null> {
  const chat = await meetings.chatOfMeeting(meetingId);
  const place = chat ? await meetings.place(chat, userId) : undefined;
  if (!chat || !place) return null;
  const facts = { ...factsFor(place), outsideOff: false };
  return canOutsideCall("read", facts) ? chat : null;
}

/** F18: typing in a meeting chat follows the right to write; other chats always may (design 4.2). */
export const mayTypeIn = (deps: MeetingSeatDeps) => (userId: string, conversationId: string) =>
  meetingSeat(deps, userId, conversationId, "typing").then(
    () => true,
    () => false,
  );
