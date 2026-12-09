// Meeting chats in the chat list (F18 design.md 2.1, 4.3; AC-F18-06): when a scheduled meeting's chat
// counts as having a first message. Real routes and database. Own database; needs the local services.
import { randomUUID } from "node:crypto";
import { sql } from "drizzle-orm";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { startAuthTestApp, type AuthTestApp } from "../../test-support/auth-app.ts";
import { roomOfFive, withTicket, type Joined } from "../../test-support/meetings-setup.ts";
import type { Person } from "../../test-support/workspaces-setup.ts";

let t: AuthTestApp;
beforeAll(async () => {
  t = await startAuthTestApp();
}, 60_000);
afterAll(async () => {
  await t.close();
}, 60_000);

const TEXT = { v: 1, blocks: [{ type: "paragraph", content: [{ type: "text", text: "hello" }] }] };
const headers = (person: Person) => ({ origin: "app://meetapp", authorization: `Bearer ${person.token}` });

const send = (who: Joined, callId: string) =>
  withTicket(t, who.ticket, {
    method: "POST",
    url: `/api/v1/calls/${callId}/chat/messages`,
    payload: { clientId: randomUUID(), body: TEXT },
  });
const setMode = (person: Person, meetingId: string, chatMode: string) =>
  t.app.inject({
    method: "PATCH",
    url: `/api/v1/meetings/${meetingId}/options`,
    payload: { chatMode },
    headers: headers(person),
  });
const firstMessageAt = async (meetingId: string) => {
  const result = await t.database.db.execute(
    sql`select first_message_at as first from conversations where meeting_id = ${meetingId}`,
  );
  return (result.rows[0] as { first: string | null } | undefined)?.first ?? null;
};

describe("a meeting chat's first message", { timeout: 60_000 }, () => {
  it("TC-F18-20 [AC-F18-06] app notes don't count; the first real message does, once", async () => {
    const r = await roomOfFive(t, "first-message");
    expect((await setMode(r.organizer, r.meeting.id, "off")).statusCode).toBe(200);
    expect((await setMode(r.organizer, r.meeting.id, "on")).statusCode).toBe(200);
    // Two "turned chat …" notes are saved, but the chat has no message yet.
    expect(await firstMessageAt(r.meeting.id)).toBeNull();

    expect((await send(r.co, r.callId)).statusCode).toBe(200);
    const first = await firstMessageAt(r.meeting.id);
    expect(first).not.toBeNull();
    expect((await send(r.host, r.callId)).statusCode).toBe(200);
    expect(await firstMessageAt(r.meeting.id)).toEqual(first);
  });
});
