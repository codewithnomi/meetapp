// F18 wiring (design.md 4.2, 4.3): how meeting chat news reaches chat people outside a call, how their
// lists hear of a first message, a setting change or a call's end, and how a call removal refreshes the
// removed person's lines.
import type { ChatEvent } from "@meetapp/contracts";
import type { Database } from "@meetapp/db";
import type { Redis } from "ioredis";
import type { CallsDeps } from "./modules/calls/admission.ts";
import type { ChatDeps } from "./modules/chat/chat-access.ts";
import { createLivePublisher } from "./modules/chats/chats-live.ts";
import { createChatsMeetingRepository, type ChatsMeetingRepository } from "./modules/chats/chats-meeting.repository.ts";

/** The live-line pieces meeting chat needs; also sets the calls' "lost the chat" hook. */
export function meetingChatLive(redis: Redis, db: Database, calls: CallsDeps) {
  const live = createLivePublisher(redis);
  const meetings = createChatsMeetingRepository(db);
  calls.chatLost = (userId) => live.control(userId, { control: "refresh" });
  return {
    liveNews: (conversationId: string, event: ChatEvent) => live.news(conversationId, event),
    meetingListChanged: async (conversationId: string, change: "added" | "changed") =>
      live.list(await meetings.chatPeopleOf(conversationId), conversationId, change),
  };
}

/** When a meeting's call ends, its chat people's lists re-read the chat (In-meeting only, AC-F18-03). */
export function listMeetingChatOnCallEnd(
  calls: CallsDeps,
  meetings: ChatsMeetingRepository,
  changed: ChatDeps["meetingListChanged"],
) {
  const hooks = calls.chatCallHooks;
  if (!hooks) return;
  calls.chatCallHooks = {
    ...hooks,
    ended: async (callId) => {
      await hooks.ended(callId);
      const chat = await meetings.chatOfCall(callId);
      if (chat) await changed(chat, "changed");
    },
  };
}
