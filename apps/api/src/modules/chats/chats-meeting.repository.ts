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
import { and, desc, eq, inArray, isNotNull, isNull, or, sql } from "drizzle-orm";

/**
 * F18 (design 4.2): a meeting chat is followed only while it may be read now. With In-meeting only
 * that is people in its running call, or organizers when no call runs (AC-F18-03).
 */
export const readableNow = sql`(${conversations.kind} <> 'meeting' or exists (
  select 1 from meetings mt where mt.id = ${conversations.meetingId} and (
    mt.chat_mode <> 'in_meeting'
    or exists (select 1 from calls k join call_attendances a on a.call_id = k.id
      where k.meeting_id = mt.id and k.ended_at is null and a.user_id = ${conversationMembers.userId}
        and a.status in ('admitted', 'in_call'))
    or (not exists (select 1 from calls k where k.meeting_id = mt.id and k.ended_at is null)
      and (mt.organizer_id = ${conversationMembers.userId} or exists (select 1 from meeting_co_organizers co
        where co.meeting_id = mt.id and co.user_id = ${conversationMembers.userId}))))))`;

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

/** At most this many meeting chats in a person's list, those with the latest activity (design 4.3). */
const LISTED_MEETING_CHATS = 200;

/**
 * The person's meeting chats for the Chat list (F18 design 4.3; AC-F18-03, 06, 08): accepted, not hidden,
 * with a first message or a call they were in, readable now; external ones in their Personal workspace.
 */
async function listRows(db: Database, userId: string, workspaceId: string, withExternal: boolean) {
  const here = and(eq(conversations.workspaceId, workspaceId), eq(conversationMembers.external, false));
  return db
    .select({
      conversation: conversations,
      member: conversationMembers,
      meetingTitle: meetings.title,
      mode: meetings.chatMode,
      organizer: sql<boolean>`(${meetings.organizerId} = ${userId} or exists (select 1 from meeting_co_organizers co
        where co.meeting_id = ${meetings.id} and co.user_id = ${userId}))`,
      stopped: sql<boolean>`(${meetingSchedules.cancelledAt} is not null or not exists (select 1 from workspace_members wm
        where wm.workspace_id = ${meetings.workspaceId} and wm.user_id = ${meetings.organizerId}))`,
    })
    .from(conversationMembers)
    .innerJoin(conversations, eq(conversations.id, conversationMembers.conversationId))
    .innerJoin(meetings, eq(meetings.id, conversations.meetingId))
    .leftJoin(meetingSchedules, eq(meetingSchedules.meetingId, meetings.id))
    .where(
      and(
        eq(conversationMembers.userId, userId),
        eq(conversationMembers.state, "accepted"),
        eq(conversationMembers.hidden, false),
        or(isNotNull(conversations.firstMessageAt), isNotNull(conversationMembers.inCallAt)),
        readableNow,
        withExternal ? or(here, eq(conversationMembers.external, true)) : here,
      ),
    )
    .orderBy(desc(sql`coalesce(${conversations.lastMessageAt}, ${conversations.createdAt})`))
    .limit(LISTED_MEETING_CHATS);
}

/** The accepted chat people of a meeting chat, for list news (design 4.3). */
async function chatPeopleOf(db: Database, conversationId: string): Promise<string[]> {
  const rows = await db
    .select({ userId: conversationMembers.userId })
    .from(conversationMembers)
    .where(and(eq(conversationMembers.conversationId, conversationId), eq(conversationMembers.state, "accepted")));
  return rows.map((row) => row.userId);
}

/** The meeting chat of a call, if the call belongs to a meeting. */
async function chatOfCall(db: Database, callId: string): Promise<string | undefined> {
  const [row] = await db
    .select({ id: conversations.id })
    .from(calls)
    .innerJoin(conversations, eq(conversations.meetingId, calls.meetingId))
    .where(eq(calls.id, callId));
  return row?.id;
}

/** A meeting's chat, if it has one yet. */
async function chatOfMeeting(db: Database, meetingId: string): Promise<string | undefined> {
  const [row] = await db
    .select({ id: conversations.id })
    .from(conversations)
    .where(eq(conversations.meetingId, meetingId));
  return row?.id;
}

/** The meeting chats of the meetings this person organizes in a workspace (they stop if the organizer leaves). */
async function organizedChats(db: Database, workspaceId: string, userId: string): Promise<string[]> {
  const rows = await db
    .select({ id: conversations.id })
    .from(conversations)
    .innerJoin(meetings, eq(meetings.id, conversations.meetingId))
    .where(and(eq(meetings.workspaceId, workspaceId), eq(meetings.organizerId, userId)));
  return rows.map((row) => row.id);
}

export function createChatsMeetingRepository(db: Database) {
  return {
    place: (conversationId: string, userId: string) => place(db, conversationId, userId),
    listRows: (userId: string, workspaceId: string, withExternal: boolean) =>
      listRows(db, userId, workspaceId, withExternal),
    chatPeopleOf: (conversationId: string) => chatPeopleOf(db, conversationId),
    chatOfCall: (callId: string) => chatOfCall(db, callId),
    chatOfMeeting: (meetingId: string) => chatOfMeeting(db, meetingId),
    organizedChats: (workspaceId: string, userId: string) => organizedChats(db, workspaceId, userId),
  };
}

export type ChatsMeetingRepository = ReturnType<typeof createChatsMeetingRepository>;
