// Integration tests for F18's database change (docs/specs/F18-meeting-chat/design.md 2.1): migration 0014
// adds the chat-people columns on a database that already holds meeting chats, with nothing rewritten.
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { sql } from "drizzle-orm";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { runMigrations } from "./migrate.ts";
import { createTestDatabase, rowsOf, type TestDatabase } from "./test-database.ts";
import { migrateBefore, newMeeting, newUser } from "./test-fixtures.ts";

const SLOW = { timeout: 60_000 };
let older: TestDatabase | undefined;

beforeAll(async () => {
  older = await createTestDatabase();
}, 60_000);

afterAll(async () => {
  await older?.drop();
}, 60_000);

describe("migration 0014 on a database with meeting chats", () => {
  it("TC-F18-08 [AC-F18-06] [AC-F18-14] [AC-F18-15] adds the columns, empty, and keeps every row", SLOW, async () => {
    if (!older) throw new Error("no database");
    const folder = mkdtempSync(join(tmpdir(), "meetapp-migrations-"));
    try {
      const { db, close } = await migrateBefore(older.url, "0014", folder);
      const { meetingId, workspaceId } = await newMeeting(db);
      const person = await newUser(db);
      // A meeting chat and a group chat member, as F14 wrote them (raw SQL: the old columns only).
      await db.execute(sql`insert into conversations (workspace_id, kind, meeting_id, last_message_at)
        values (${workspaceId}, 'meeting', ${meetingId}, now())`);
      await db.execute(
        sql`insert into conversations (workspace_id, kind, name) values (${workspaceId}, 'group', 'Team')`,
      );
      await db.execute(sql`insert into conversation_members (conversation_id, user_id, workspace_id, state)
        select id, ${person}, ${workspaceId}, 'accepted' from conversations where name = 'Team'`);
      await close();

      await runMigrations(older.url);

      const columns = await rowsOf<{ table_name: string; column_name: string; is_nullable: string }>(
        older.db,
        sql`select table_name, column_name, is_nullable from information_schema.columns
          where (table_name = 'conversation_members' and column_name in ('in_call_at', 'removed_from_call_at'))
             or (table_name = 'conversations' and column_name = 'first_message_at')
          order by column_name`,
      );
      expect(columns).toEqual([
        { table_name: "conversations", column_name: "first_message_at", is_nullable: "YES" },
        { table_name: "conversation_members", column_name: "in_call_at", is_nullable: "YES" },
        { table_name: "conversation_members", column_name: "removed_from_call_at", is_nullable: "YES" },
      ]);
      const chats = await rowsOf<{ kind: string; first: Date | null; last: Date | null }>(
        older.db,
        sql`select kind, first_message_at as first, last_message_at as last from conversations
          where workspace_id = ${workspaceId} order by kind`,
      );
      // Nothing is filled here: the fill-in step does that (design 2.3).
      expect(chats.map((c) => [c.kind, c.first])).toEqual([
        ["group", null],
        ["meeting", null],
      ]);
      expect(chats.find((c) => c.kind === "meeting")?.last).not.toBeNull();
      const members = await rowsOf<{ state: string; in_call: Date | null; removed: Date | null }>(
        older.db,
        sql`select state, in_call_at as in_call, removed_from_call_at as removed from conversation_members
          where user_id = ${person}`,
      );
      expect(members).toEqual([{ state: "accepted", in_call: null, removed: null }]);
    } finally {
      rmSync(folder, { recursive: true, force: true });
    }
  });
});
