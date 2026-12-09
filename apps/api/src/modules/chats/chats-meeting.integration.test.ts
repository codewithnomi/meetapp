// Meeting chats in the chat list (F18 design.md 2.1, 4.3; AC-F18-06, 08): when a scheduled meeting's
// chat counts as having a first message, and external people when outside chat is off. Real routes and database. Own database; needs the local services.
import { randomUUID } from "node:crypto";
import { workspaces } from "@meetapp/db";
import { eq, sql } from "drizzle-orm";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { startAuthTestApp, type AuthTestApp } from "../../test-support/auth-app.ts";
import { chatOf, TEXT } from "../../test-support/meeting-chat-setup.ts";
import { joined, meetingWithTeam, roomOfFive, withTicket, type Joined } from "../../test-support/meetings-setup.ts";
import { caller, errorCode, newPerson, type Person } from "../../test-support/workspaces-setup.ts";

let t: AuthTestApp;
beforeAll(async () => {
  t = await startAuthTestApp();
}, 60_000);
afterAll(async () => {
  await t.close();
}, 60_000);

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

describe("external people when outside chat is off", () => {
  it("TC-F18-24 [AC-F18-08] they read but can't write outside a call; members still write", async () => {
    const { meeting, organizer, members } = await meetingWithTeam(t, "outside-off", 1, { lobbyBypass: "everyone" });
    const [member] = members;
    if (!member) throw new Error("member missing");
    const outsider = await newPerson(t, "outside-off-ext");
    const host = await joined(t, meeting, organizer);
    await joined(t, meeting, member);
    await joined(t, meeting, outsider);
    await withTicket(t, host.ticket, { method: "POST", url: `/api/v1/calls/${host.call?.callId ?? ""}/end` });
    await t.database.db
      .update(workspaces)
      .set({ allowOutsideChat: false })
      .where(eq(workspaces.id, meeting.workspaceId));
    const chat = await chatOf(t, meeting.id);
    const write = (who: Person) =>
      caller(t)(who.token, "POST", `/api/v1/conversations/${chat}/messages`, { clientId: randomUUID(), body: TEXT });

    const refused = await write(outsider);
    expect(refused.statusCode).toBe(403);
    expect(errorCode(refused)).toBe("CHAT_OUTSIDE_OFF");
    expect((await caller(t)(outsider.token, "GET", `/api/v1/conversations/${chat}/messages`)).statusCode).toBe(200);
    // Someone external being in it doesn't lock the chat for members.
    expect((await write(member)).statusCode).toBe(200);
  });
});
