// Meeting chats in the chat list (F18 design.md 2.1, 4.3; AC-F18-06, 08): when a scheduled meeting's
// chat counts as having a first message, and external people when outside chat is off. Real routes and database. Own database; needs the local services.
import { randomUUID } from "node:crypto";
import { workspaces } from "@meetapp/db";
import { eq, sql } from "drizzle-orm";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { startAuthTestApp, type AuthTestApp } from "../../test-support/auth-app.ts";
import { chatOf, scheduleMeeting, setInvitees, team, TEXT } from "../../test-support/meeting-chat-setup.ts";
import {
  joined,
  meetingWithTeam,
  roomOfFive,
  withTicket,
  type Joined,
  type TestMeeting,
} from "../../test-support/meetings-setup.ts";
import { caller, errorCode, newPerson, seedPersonal, type Person } from "../../test-support/workspaces-setup.ts";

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

interface Listed {
  id: string;
  kind: string;
  title: string;
  unread: number;
  pinned: boolean;
  muted: boolean;
  readOnlyReason: string | null;
  moderate?: boolean;
}
const listOf = async (who: Person, workspaceId: string) =>
  (await caller(t)(who.token, "GET", `/api/v1/workspaces/${workspaceId}/conversations?filter=all`)).json<{
    conversations: Listed[];
  }>().conversations;
const listed = async (who: Person, workspaceId: string, chat: string) =>
  (await listOf(who, workspaceId)).find((item) => item.id === chat);
const write = (who: Person, chat: string) =>
  caller(t)(who.token, "POST", `/api/v1/conversations/${chat}/messages`, { clientId: randomUUID(), body: TEXT });

describe("meeting chats in the Chat list", () => {
  it("TC-F18-19 [AC-F18-06] a scheduled meeting's chat shows once it has a message, unread for all but the sender", async () => {
    const { owner, members, workspaceId } = await team(t, "list-first", 2);
    const [ana, ben] = members;
    if (!ana || !ben) throw new Error("people missing");
    const meetingId = await scheduleMeeting(t, owner, workspaceId, [{ userId: ana.id }, { userId: ben.id }]);
    const chat = await chatOf(t, meetingId);
    for (const who of [owner, ana, ben]) expect(await listed(who, workspaceId, chat)).toBeUndefined();
    expect((await write(ana, chat)).statusCode).toBe(200);
    expect(await listed(ana, workspaceId, chat)).toMatchObject({
      kind: "meeting",
      title: "Weekly planning",
      unread: 0,
    });
    for (const who of [owner, ben]) expect((await listed(who, workspaceId, chat))?.unread).toBe(1);
    expect((await listed(owner, workspaceId, chat))?.moderate).toBe(true);
  });

  it("TC-F18-21 [AC-F18-06] people who were in a call keep it with no messages; invitees who weren't don't see it", async () => {
    const { owner, members, workspaceId } = await team(t, "list-call", 2);
    const [ana, ben] = members;
    if (!ana || !ben) throw new Error("people missing");
    const meetingId = await scheduleMeeting(t, owner, workspaceId, [{ userId: ana.id }, { userId: ben.id }]);
    const details = await caller(t)(owner.token, "GET", `/api/v1/meetings/${meetingId}/schedule`);
    const { link, meetingNumber, passcode } = details.json<Pick<TestMeeting, "link" | "meetingNumber" | "passcode">>();
    const meeting = { id: meetingId, workspaceId, organizer: owner, link, meetingNumber, passcode };
    const host = await joined(t, meeting, owner);
    await joined(t, meeting, ana);
    await withTicket(t, host.ticket, { method: "POST", url: `/api/v1/calls/${host.call?.callId ?? ""}/end` });
    const chat = await chatOf(t, meetingId);
    expect(await listed(ana, workspaceId, chat)).toBeDefined();
    expect(await listed(ben, workspaceId, chat)).toBeUndefined();
  });

  it("TC-F18-22 [AC-F18-14] someone invited later gets the chat with its history", async () => {
    const { owner, members, workspaceId } = await team(t, "list-later", 1);
    const [late] = members;
    if (!late) throw new Error("member missing");
    const meetingId = await scheduleMeeting(t, owner, workspaceId, []);
    const chat = await chatOf(t, meetingId);
    await write(owner, chat);
    await setInvitees(t, owner, meetingId, [{ userId: late.id }]);
    expect(await listed(late, workspaceId, chat)).toBeDefined();
    const page = await caller(t)(late.token, "GET", `/api/v1/conversations/${chat}/messages`);
    expect(page.json<{ messages: unknown[] }>().messages.length).toBeGreaterThanOrEqual(1);
  });

  it("TC-F18-23 [AC-F18-08] an external person finds the chat in their Personal workspace, not the host's", async () => {
    const { meeting, organizer } = await meetingWithTeam(t, "list-ext", 0, { lobbyBypass: "everyone" });
    const outsider = await newPerson(t, "list-ext-person");
    const personal = await seedPersonal(t, outsider);
    const host = await joined(t, meeting, organizer);
    await joined(t, meeting, outsider);
    await withTicket(t, host.ticket, { method: "POST", url: `/api/v1/calls/${host.call?.callId ?? ""}/end` });
    const chat = await chatOf(t, meeting.id);
    expect(await listed(outsider, personal, chat)).toBeDefined();
    expect(await listed(organizer, meeting.workspaceId, chat)).toBeDefined();
  });

  it("TC-F18-13 TC-F18-14 TC-F18-24 [AC-F18-02] [AC-F18-03] [AC-F18-08] the list says why a meeting chat is read-only, per viewer", async () => {
    const { owner, members, workspaceId } = await team(t, "list-reasons", 1);
    const [ana] = members;
    if (!ana) throw new Error("member missing");
    const meetingId = await scheduleMeeting(t, owner, workspaceId, [{ userId: ana.id }]);
    const chat = await chatOf(t, meetingId);
    await write(ana, chat);
    const setMode = (chatMode: string) =>
      caller(t)(owner.token, "PATCH", `/api/v1/meetings/${meetingId}/options`, { chatMode });
    await setMode("off");
    expect((await listed(ana, workspaceId, chat))?.readOnlyReason).toBe("chat_off");
    await setMode("in_meeting");
    expect(await listed(ana, workspaceId, chat)).toBeUndefined();
    expect((await listed(owner, workspaceId, chat))?.readOnlyReason).toBe("in_meeting_only");
    await setMode("on");
    expect((await listed(ana, workspaceId, chat))?.readOnlyReason).toBeNull();
  });

  it('TC-F18-26 TC-F18-27 [AC-F18-09] pin, mute and hide per person; read marks and "Seen" work for meeting chats', async () => {
    const { owner, members, workspaceId } = await team(t, "list-mine", 1);
    const [ana] = members;
    if (!ana) throw new Error("member missing");
    const meetingId = await scheduleMeeting(t, owner, workspaceId, [{ userId: ana.id }]);
    const chat = await chatOf(t, meetingId);
    await write(owner, chat);
    const mine = (who: Person, change: object) =>
      caller(t)(who.token, "PATCH", `/api/v1/conversations/${chat}/me`, change);
    expect((await mine(ana, { pinned: true, muted: true })).statusCode).toBeLessThan(300);
    expect(await listed(ana, workspaceId, chat)).toMatchObject({ pinned: true, muted: true });
    expect((await listed(owner, workspaceId, chat))?.pinned).toBe(false);
    const read = await caller(t)(ana.token, "PUT", `/api/v1/conversations/${chat}/read`, { seq: 1_000 });
    expect(read.statusCode).toBeLessThan(300);
    expect((await listed(ana, workspaceId, chat))?.unread).toBe(0);
    expect((await mine(ana, { hidden: true })).statusCode).toBeLessThan(300);
    expect(await listed(ana, workspaceId, chat)).toBeUndefined();
  });

  it("TC-F18-28 [AC-F18-09] names never carry an email address", async () => {
    const { owner, members, workspaceId } = await team(t, "list-names", 1);
    const [ana] = members;
    if (!ana) throw new Error("member missing");
    const meetingId = await scheduleMeeting(t, owner, workspaceId, [{ userId: ana.id }]);
    const chat = await chatOf(t, meetingId);
    await write(ana, chat);
    const page = await caller(t)(owner.token, "GET", `/api/v1/conversations/${chat}/messages`);
    const list = await caller(t)(owner.token, "GET", `/api/v1/workspaces/${workspaceId}/conversations?filter=all`);
    for (const answer of [page.body, list.body]) {
      expect(answer).not.toContain(ana.email);
      expect(answer).not.toContain(owner.email);
    }
  });
});
