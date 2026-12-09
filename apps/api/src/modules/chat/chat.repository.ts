// Chat storage (F03 design.md sections 3.2–3.4 and 4). Database access only: every query is limited
// to one meeting, which the service reached through the caller's ticket (S2).
import {
  type Database,
  type Executor,
  chatEvents,
  chatMessages,
  conversations,
  meetings,
  meetingSchedules,
  type ChatMessage,
} from "@meetapp/db";
import { meetingConversation, meetingOf, type ChatPlace } from "./meeting-conversation.repository.ts";

export type { ChatPlace };
import { and, asc, desc, eq, gt, gte, inArray, isNull, lt, lte, or, sql } from "drizzle-orm";
import { claimAttachments } from "./chat-files.repository.ts";
import type { Who } from "./chat-who.ts";

export type NewChatMessage = typeof chatMessages.$inferInsert;

/** What a person may read: F14 history choice and leaving (AC-17, 18). */
interface Window {
  from: Date | null;
  until: Date | null;
  /** F15 chats: the reader's account, so other people's "Missed call" notes stay out. */
  viewer?: string | undefined;
}

/**
 * Leaves out "Missed call" notes meant for someone else (F15 AC-F15-15): each is seen only by the person
 * who missed the call. Every other message passes.
 */
const notOthersMissedCall = (viewer: string) =>
  sql`not (${chatMessages.kind} = 'system' and ${chatMessages.system} ->> 'event' = 'call_missed' and coalesce(${chatMessages.system} ->> 'forUserId', '') <> ${viewer})`;

/** Where a page of history starts: the oldest message already shown (time, then id). */
export interface Cursor {
  createdAt: Date;
  id: string;
}

const olderThan = (cursor: Cursor) =>
  or(
    lt(chatMessages.createdAt, cursor.createdAt),
    and(eq(chatMessages.createdAt, cursor.createdAt), lt(chatMessages.id, cursor.id)),
  );

/** The next event number for a conversation; its row is locked so numbers never repeat. */
async function nextSeq(executor: Executor, conversationId: string): Promise<number> {
  await executor.execute(sql`select 1 from ${conversations} where ${conversations.id} = ${conversationId} for update`);
  const [row] = await executor
    .select({ last: sql<number>`coalesce(max(${chatEvents.seq}), 0)::int` })
    .from(chatEvents)
    .where(eq(chatEvents.conversationId, conversationId));
  return (row?.last ?? 0) + 1;
}

/** Keeps a piece of chat news for catching up, and returns its number (design 3.4). */
export async function recordEvent(
  executor: Executor,
  where: ChatPlace,
  type: string,
  payload: Record<string, unknown>,
): Promise<number> {
  // Only these fields: callers may pass a whole message or poll row.
  const { workspaceId } = where;
  const meetingId = where.meetingId ?? null;
  const conversationId =
    where.conversationId ?? (await meetingConversation(executor, workspaceId, meetingOf({ meetingId })));
  const seq = await nextSeq(executor, conversationId);
  await executor.insert(chatEvents).values({ workspaceId, meetingId, conversationId, seq, type, payload });
  return seq;
}

/**
 * Saves a message and its event together. When the same sender already sent this `clientId`, nothing
 * is added and the saved message comes back with `created: false` (AC-F03-05).
 */
/** Thrown inside the save when the files named aren't this sender's ready, unsent files. */
export class AttachmentsNotYoursError extends Error {
  constructor() {
    super("attachments can't be sent with this message");
    this.name = "AttachmentsNotYoursError";
  }
}

/** Thrown inside the save when a meeting chat was closed for writing meanwhile (F18 design 3). */
export class MeetingChatClosedError extends Error {
  readonly reason: "chat_off" | "cancelled";
  constructor(reason: "chat_off" | "cancelled") {
    super("the meeting chat is closed for writing");
    this.name = "MeetingChatClosedError";
    this.reason = reason;
  }
}

/**
 * A message written in a meeting chat from outside its call (no join, not an app note) is saved only if
 * the chat is still On and the meeting isn't cancelled. Both rows are held while saving, so a setting
 * change or a cancel waits for it and a message can't slip in after either (F18 TC-F18-66).
 */
async function checkStillOpen(tx: Executor, message: NewChatMessage) {
  const fromOutside = message.meetingId && !message.senderAttendanceId && message.kind !== "system";
  if (!fromOutside) return;
  const meetingId = message.meetingId ?? "";
  const [row] = await tx
    .select({ chatMode: meetings.chatMode })
    .from(meetings)
    .where(eq(meetings.id, meetingId))
    .for("share");
  if (row?.chatMode !== "on") throw new MeetingChatClosedError("chat_off");
  const [schedule] = await tx
    .select({ cancelledAt: meetingSchedules.cancelledAt })
    .from(meetingSchedules)
    .where(eq(meetingSchedules.meetingId, meetingId))
    .for("share");
  if (schedule?.cancelledAt) throw new MeetingChatClosedError("cancelled");
}

async function insertMessage(db: Database, message: NewChatMessage, eventType: string, attachmentIds: string[] = []) {
  return db.transaction(async (tx) => {
    await checkStillOpen(tx, message);
    const conversationId =
      message.conversationId ??
      (await meetingConversation(tx, message.workspaceId, meetingOf({ meetingId: message.meetingId ?? null })));
    const [saved] = await tx
      .insert(chatMessages)
      .values({ ...message, conversationId })
      .onConflictDoNothing()
      .returning();
    if (!saved) {
      const [existing] = await tx
        .select()
        .from(chatMessages)
        .where(
          and(
            message.senderAttendanceId
              ? eq(chatMessages.senderAttendanceId, message.senderAttendanceId)
              : and(isNull(chatMessages.senderAttendanceId), eq(chatMessages.senderUserId, message.senderUserId ?? "")),
            eq(chatMessages.clientId, message.clientId),
          ),
        );
      if (!existing) throw new Error("message neither saved nor found");
      return { message: existing, created: false as const };
    }
    const uploader: Who = saved.senderAttendanceId
      ? { attendanceId: saved.senderAttendanceId, userId: null }
      : { attendanceId: null, userId: saved.senderUserId ?? "" };
    const claim = { ids: attachmentIds, messageId: saved.id, conversationId, uploader };
    if (!(await claimAttachments(tx, claim))) throw new AttachmentsNotYoursError();
    // The chat list orders chats by their newest activity (F14 AC-F14-01).
    await tx.update(conversations).set({ lastMessageAt: saved.createdAt }).where(eq(conversations.id, conversationId));
    // App notes (setting changes, "left", calls) don't make a scheduled meeting's chat appear (F18 AC-F18-06).
    const first =
      saved.kind !== "system" &&
      (
        await tx
          .update(conversations)
          .set({ firstMessageAt: saved.createdAt })
          .where(and(eq(conversations.id, conversationId), isNull(conversations.firstMessageAt)))
          .returning({ id: conversations.id })
      ).length > 0;
    const seq = await recordEvent(tx, saved, eventType, { id: saved.id });
    return { message: saved, created: true as const, seq, first };
  });
}

/** Events after `after`, oldest first, and the oldest number still kept. */
async function eventsAfter(db: Database, conversationId: string, after: number) {
  const rows = await db
    .select()
    .from(chatEvents)
    .where(and(eq(chatEvents.conversationId, conversationId), gt(chatEvents.seq, after)))
    .orderBy(asc(chatEvents.seq))
    .limit(500);
  const [oldest] = await db
    .select({ seq: sql<number | null>`min(${chatEvents.seq})::int` })
    .from(chatEvents)
    .where(eq(chatEvents.conversationId, conversationId));
  return { rows, oldestKept: oldest?.seq ?? null };
}

/** Of these messages, the "Missed call" notes meant for someone other than `viewer` (F15). */
async function hiddenFrom(db: Database, conversationId: string, ids: string[], viewer: string): Promise<Set<string>> {
  if (ids.length === 0) return new Set();
  const rows = await db
    .select({ id: chatMessages.id })
    .from(chatMessages)
    .where(
      and(
        eq(chatMessages.conversationId, conversationId),
        inArray(chatMessages.id, ids),
        sql`not (${notOthersMissedCall(viewer)})`,
      ),
    );
  return new Set(rows.map((row) => row.id));
}

export function createChatRepository(db: Database) {
  return {
    /** The newest news number of a meeting (0 before any), sent with the first page (verification round 1). */
    lastSeq: async (conversationId: string): Promise<number> => {
      const [row] = await db
        .select({ last: sql<number>`coalesce(max(${chatEvents.seq}), 0)::int` })
        .from(chatEvents)
        .where(eq(chatEvents.conversationId, conversationId));
      return row?.last ?? 0;
    },
    insertMessage: (message: NewChatMessage, eventType: string, attachmentIds?: string[]) =>
      insertMessage(db, message, eventType, attachmentIds),
    /** One page of a meeting's history, newest first (the app shows them oldest at the top). */
    page: (conversationId: string, limit: number, before?: Cursor, window?: Window): Promise<ChatMessage[]> =>
      db
        .select()
        .from(chatMessages)
        .where(
          and(
            eq(chatMessages.conversationId, conversationId),
            before ? olderThan(before) : undefined,
            window?.from ? gte(chatMessages.createdAt, window.from) : undefined,
            window?.until ? lte(chatMessages.createdAt, window.until) : undefined,
            window?.viewer ? notOthersMissedCall(window.viewer) : undefined,
          ),
        )
        .orderBy(desc(chatMessages.createdAt), desc(chatMessages.id))
        .limit(limit),
    one: async (conversationId: string, id: string): Promise<ChatMessage | undefined> => {
      const [row] = await db
        .select()
        .from(chatMessages)
        .where(and(eq(chatMessages.conversationId, conversationId), eq(chatMessages.id, id)));
      return row;
    },
    eventsAfter: (conversationId: string, after: number) => eventsAfter(db, conversationId, after),
    hiddenFrom: (conversationId: string, ids: string[], viewer: string) => hiddenFrom(db, conversationId, ids, viewer),
    /** The meeting's conversation (made on first need), for meeting chat requests (D065). */
    conversationOf: (workspaceId: string, meetingId: string) => meetingConversation(db, workspaceId, meetingId),
  };
}

export type ChatRepository = ReturnType<typeof createChatRepository>;

export type { ChatMessage } from "@meetapp/db";
