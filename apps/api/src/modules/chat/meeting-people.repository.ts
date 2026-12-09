// A meeting chat's chat people (F18 design.md 2.2): rows in `conversation_members` for the meeting's
// conversation. Called inside the change that causes them (create, invite, co-organizers, getting into
// a call, removal from a call, leaving the workspace). Database access only.
import {
  callAttendances,
  conversationMembers,
  conversations,
  meetingCoOrganizers,
  meetingInvitees,
  meetings,
  type Executor,
} from "@meetapp/db";
import { and, count, eq, inArray, isNotNull, isNull, sql } from "drizzle-orm";
import { meetingConversation } from "./meeting-conversation.repository.ts";

/** At most this many people become chat people by getting into calls (AC-F18-17). */
export const CHAT_PEOPLE_FROM_CALLS = 1000;

interface MeetingScope {
  meetingId: string;
  workspaceId: string;
}

/** The organizer, invited members and co-organizers: chat people at once; a fresh invite undoes a call removal. */
export async function addChatPeople(executor: Executor, scope: MeetingScope, userIds: string[]): Promise<void> {
  const ids = [...new Set(userIds)];
  if (ids.length === 0) return;
  const conversationId = await meetingConversation(executor, scope.workspaceId, scope.meetingId);
  await executor
    .insert(conversationMembers)
    .values(
      ids.map((userId) => ({ conversationId, userId, workspaceId: scope.workspaceId, state: "accepted" as const })),
    )
    .onConflictDoUpdate({
      target: [conversationMembers.conversationId, conversationMembers.userId],
      set: { state: "accepted", external: false, removedFromCallAt: null, updatedAt: sql`now()` },
    });
}

/** People who still have a role in the meeting: organizer, co-organizers, invited members. */
function stillInvolved(meetingId: string) {
  return sql`(select ${meetings.organizerId} from ${meetings} where ${meetings.id} = ${meetingId}
    union select ${meetingCoOrganizers.userId} from ${meetingCoOrganizers} where ${meetingCoOrganizers.meetingId} = ${meetingId}
    union select ${meetingInvitees.userId} from ${meetingInvitees}
      where ${meetingInvitees.meetingId} = ${meetingId} and ${meetingInvitees.userId} is not null)`;
}

/**
 * People no longer invited or co-organizer lose the chat, unless they were in a call or still have
 * another role (AC-F18-14). Returns who lost it.
 */
export async function dropChatPeople(executor: Executor, meetingId: string, userIds: string[]): Promise<string[]> {
  if (userIds.length === 0) return [];
  const rows = await executor
    .update(conversationMembers)
    .set({ state: "removed", leftAt: sql`now()` })
    .where(
      and(
        inArray(conversationMembers.userId, userIds),
        eq(
          conversationMembers.conversationId,
          sql`(select ${conversations.id} from ${conversations} where ${conversations.meetingId} = ${meetingId})`,
        ),
        eq(conversationMembers.state, "accepted"),
        isNull(conversationMembers.inCallAt),
        sql`${conversationMembers.userId} not in ${stillInvolved(meetingId)}`,
      ),
    )
    .returning({ userId: conversationMembers.userId });
  return rows.map((row) => row.userId);
}

async function fromCallCount(executor: Executor, conversationId: string): Promise<number> {
  const [row] = await executor
    .select({ n: count() })
    .from(conversationMembers)
    .where(and(eq(conversationMembers.conversationId, conversationId), isNotNull(conversationMembers.inCallAt)));
  return row?.n ?? 0;
}

/**
 * Signed-in people just let into a meeting's call become chat people (AC-F18-11), with whether they're
 * external worked out now. Someone a call removal took the chat from stays without it (AC-F18-15); past
 * 1,000 people from calls nobody more is added (AC-F18-17). Runs inside the meeting's lock
 * (`calls.locked`), so two joins can't both take the last place. Returns who was refused by the cap.
 */
export async function chatPeopleFromCall(executor: Executor, attendanceIds: string[], at: Date): Promise<string[]> {
  if (attendanceIds.length === 0) return [];
  const people = await executor
    .select({
      userId: callAttendances.userId,
      meetingId: callAttendances.meetingId,
      workspaceId: callAttendances.workspaceId,
      group: callAttendances.participantGroup,
    })
    .from(callAttendances)
    .where(
      and(
        inArray(callAttendances.id, attendanceIds),
        isNotNull(callAttendances.userId),
        isNotNull(callAttendances.meetingId),
      ),
    );
  const refused: string[] = [];
  for (const person of people) {
    if (!person.userId || !person.meetingId) continue;
    const conversationId = await meetingConversation(executor, person.workspaceId, person.meetingId);
    const [row] = await executor
      .select()
      .from(conversationMembers)
      .where(
        and(eq(conversationMembers.conversationId, conversationId), eq(conversationMembers.userId, person.userId)),
      );
    if (row?.removedFromCallAt) continue;
    if (!row?.inCallAt && (await fromCallCount(executor, conversationId)) >= CHAT_PEOPLE_FROM_CALLS) {
      refused.push(person.userId);
      continue;
    }
    const values = { state: "accepted" as const, external: person.group === "external", leftAt: null };
    await executor
      .insert(conversationMembers)
      .values({ conversationId, userId: person.userId, workspaceId: person.workspaceId, inCallAt: at, ...values })
      .onConflictDoUpdate({
        target: [conversationMembers.conversationId, conversationMembers.userId],
        set: { ...values, inCallAt: sql`coalesce(${conversationMembers.inCallAt}, ${at})`, updatedAt: sql`now()` },
      });
  }
  return refused;
}

/** An organizer removed this person from the call: they lose the chat until invited again (AC-F18-15). */
export async function chatTakenByCallRemoval(executor: Executor, attendanceId: string, at: Date): Promise<void> {
  const [person] = await executor
    .select({
      userId: callAttendances.userId,
      meetingId: callAttendances.meetingId,
      workspaceId: callAttendances.workspaceId,
    })
    .from(callAttendances)
    .where(eq(callAttendances.id, attendanceId));
  if (!person?.userId || !person.meetingId) return;
  const conversationId = await meetingConversation(executor, person.workspaceId, person.meetingId);
  const values = { state: "removed" as const, removedFromCallAt: at, leftAt: at };
  await executor
    .insert(conversationMembers)
    .values({ conversationId, userId: person.userId, workspaceId: person.workspaceId, ...values })
    .onConflictDoUpdate({
      target: [conversationMembers.conversationId, conversationMembers.userId],
      set: { ...values, updatedAt: sql`now()` },
    });
}

/**
 * Someone left or was removed from a workspace: they lose its meeting chats (AC-F18-16). Rows where they
 * are external in other workspaces stay. Returns the conversations they lost.
 */
export async function leaveMeetingChats(executor: Executor, workspaceId: string, userId: string): Promise<string[]> {
  const meetingChats = executor
    .select({ id: conversations.id })
    .from(conversations)
    .where(and(eq(conversations.workspaceId, workspaceId), eq(conversations.kind, "meeting")));
  const rows = await executor
    .update(conversationMembers)
    .set({ state: "removed", leftAt: sql`now()` })
    .where(
      and(
        eq(conversationMembers.workspaceId, workspaceId),
        eq(conversationMembers.userId, userId),
        eq(conversationMembers.state, "accepted"),
        inArray(conversationMembers.conversationId, meetingChats),
      ),
    )
    .returning({ conversationId: conversationMembers.conversationId });
  return rows.map((row) => row.conversationId);
}
