// What a meeting chat's rights need to know about one person, read fresh for every request (F18
// design.md 3, 4.1): their chat-people row, the meeting's setting and state, its running call and whether
// they are in it, and whether they are a workspace member now. Database access only.
import {
  callAttendances,
  calls,
  conversationMembers,
  conversations,
  meetingCoOrganizers,
  meetings,
  meetingSchedules,
  workspaceMembers,
  type Database,
} from "@meetapp/db";
import { and, eq, inArray, isNull } from "drizzle-orm";

export interface MeetingChatPlace {
  conversationId: string;
  meetingId: string;
  workspaceId: string;
  chatMode: "on" | "in_meeting" | "off";
  /** Has an accepted chat-people row. */
  chatPerson: boolean;
  organizer: boolean;
  stopped: boolean;
  member: boolean;
  callId: string | null;
  inCall: boolean;
}

const isMember = async (db: Database, workspaceId: string, userId: string) =>
  (
    await db
      .select({ userId: workspaceMembers.userId })
      .from(workspaceMembers)
      .where(and(eq(workspaceMembers.workspaceId, workspaceId), eq(workspaceMembers.userId, userId)))
  ).length > 0;

/** The meeting's running call, and whether this person is in it. */
async function callOf(db: Database, meetingId: string, userId: string) {
  const [running] = await db
    .select({ id: calls.id })
    .from(calls)
    .where(and(eq(calls.meetingId, meetingId), isNull(calls.endedAt)));
  if (!running) return { callId: null, inCall: false };
  const seats = await db
    .select({ id: callAttendances.id })
    .from(callAttendances)
    .where(
      and(
        eq(callAttendances.callId, running.id),
        eq(callAttendances.userId, userId),
        inArray(callAttendances.status, ["admitted", "in_call"]),
      ),
    );
  return { callId: running.id, inCall: seats.length > 0 };
}

/** The place, or undefined when the conversation isn't a meeting chat. */
async function place(db: Database, conversationId: string, userId: string): Promise<MeetingChatPlace | undefined> {
  const [row] = await db
    .select({ conversation: conversations, meeting: meetings, cancelledAt: meetingSchedules.cancelledAt })
    .from(conversations)
    .innerJoin(meetings, eq(meetings.id, conversations.meetingId))
    .leftJoin(meetingSchedules, eq(meetingSchedules.meetingId, meetings.id))
    .where(and(eq(conversations.id, conversationId), eq(conversations.kind, "meeting")));
  if (!row) return undefined;
  const { meeting } = row;
  const [chatRow] = await db
    .select({ state: conversationMembers.state })
    .from(conversationMembers)
    .where(and(eq(conversationMembers.conversationId, conversationId), eq(conversationMembers.userId, userId)));
  const member = await isMember(db, meeting.workspaceId, userId);
  const organizerIsMember = await isMember(db, meeting.workspaceId, meeting.organizerId);
  const coOrganizer =
    (
      await db
        .select({ userId: meetingCoOrganizers.userId })
        .from(meetingCoOrganizers)
        .where(and(eq(meetingCoOrganizers.meetingId, meeting.id), eq(meetingCoOrganizers.userId, userId)))
    ).length > 0;
  return {
    conversationId,
    meetingId: meeting.id,
    workspaceId: meeting.workspaceId,
    chatMode: meeting.chatMode,
    chatPerson: chatRow?.state === "accepted",
    // A co-organizer counts only while still a workspace member, as F02's managing check does.
    organizer: meeting.organizerId === userId || (coOrganizer && member),
    stopped: row.cancelledAt !== null || !organizerIsMember,
    member,
    ...(await callOf(db, meeting.id, userId)),
  };
}

export function createChatsMeetingRepository(db: Database) {
  return {
    place: (conversationId: string, userId: string) => place(db, conversationId, userId),
  };
}

export type ChatsMeetingRepository = ReturnType<typeof createChatsMeetingRepository>;
