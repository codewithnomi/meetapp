// A meeting chat across its calls (F18 design.md 2.2, 2.5, 4.2; AC-F18-10, 11): people who join by link
// get the chat with what was written before and keep it after; inside and outside the call it is one chat;
// the setting during a call; reactions in a call belong to the person's account. Real routes and database. Own database;
// needs the local services.
import { randomUUID } from "node:crypto";
import { sql } from "drizzle-orm";
import { Redis } from "ioredis";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { startAuthTestApp, type AuthTestApp } from "../../test-support/auth-app.ts";
import { setting } from "../../test-support/integration.ts";
import { chatOf, scheduleMeeting, team, TEXT } from "../../test-support/meeting-chat-setup.ts";
import {
  joined,
  meetingWithTeam,
  newDeviceKey,
  withTicket,
  type Joined,
  type TestMeeting,
} from "../../test-support/meetings-setup.ts";
import { caller, errorCode, newPerson, type Person } from "../../test-support/workspaces-setup.ts";
import { channels } from "../chats/chats-live.ts";

let t: AuthTestApp;
beforeAll(async () => {
  t = await startAuthTestApp();
}, 60_000);
afterAll(async () => {
  await t.close();
}, 60_000);

describe("joining by link", () => {
  it(
    "TC-F18-32 [AC-F18-11] a member and an external person read the history in the call and keep the chat after",
    { timeout: 60_000 },
    async () => {
      const { meeting, organizer, members } = await meetingWithTeam(t, "by-link", 1, { lobbyBypass: "everyone" });
      const [walkIn] = members;
      if (!walkIn) throw new Error("member missing");
      const outsider = await newPerson(t, "by-link-ext");
      const chat = await chatOf(t, meeting.id);
      const before = await caller(t)(organizer.token, "POST", `/api/v1/conversations/${chat}/messages`, {
        clientId: randomUUID(),
        body: TEXT,
      });
      expect(before.statusCode).toBe(200);
      const host = await joined(t, meeting, organizer);
      for (const person of [walkIn, outsider]) {
        const seat = await joined(t, meeting, person);
        const inCall = await withTicket(t, seat.ticket, {
          method: "GET",
          url: `/api/v1/calls/${seat.call?.callId ?? ""}/chat/messages`,
        });
        expect(inCall.json<{ messages: { id: string }[] }>().messages.map((m) => m.id)).toContain(
          before.json<{ id: string }>().id,
        );
      }
      await withTicket(t, host.ticket, { method: "POST", url: `/api/v1/calls/${host.call?.callId ?? ""}/end` });
      for (const person of [walkIn, outsider]) {
        expect((await caller(t)(person.token, "GET", `/api/v1/conversations/${chat}/messages`)).statusCode).toBe(200);
      }
    },
  );
});

describe("one chat inside and outside the call", () => {
  async function scheduledCall(label: string) {
    const { owner, members, workspaceId } = await team(t, label, 1);
    const [invitee] = members;
    if (!invitee) throw new Error("member missing");
    const meetingId = await scheduleMeeting(t, owner, workspaceId, [{ userId: invitee.id }]);
    const details = await caller(t)(owner.token, "GET", `/api/v1/meetings/${meetingId}/schedule`);
    const { link, meetingNumber, passcode } = details.json<Pick<TestMeeting, "link" | "meetingNumber" | "passcode">>();
    const meeting = { id: meetingId, workspaceId, organizer: owner, link, meetingNumber, passcode };
    const host = await joined(t, meeting, owner);
    return { owner, invitee, meetingId, host, chat: await chatOf(t, meetingId) };
  }
  const outside = (who: Person, chat: string) =>
    caller(t)(who.token, "POST", `/api/v1/conversations/${chat}/messages`, { clientId: randomUUID(), body: TEXT });
  const inside = (seat: Joined) =>
    withTicket(t, seat.ticket, {
      method: "POST",
      url: `/api/v1/calls/${seat.call?.callId ?? ""}/chat/messages`,
      payload: { clientId: randomUUID(), body: TEXT },
    });

  it(
    "TC-F18-29 [AC-F18-10] what is written outside shows in the call, and the call's messages reach the live line",
    { timeout: 60_000 },
    async () => {
      const { invitee, host, chat } = await scheduledCall("both-ways");
      const heard: string[] = [];
      const listener = new Redis({ host: "127.0.0.1", port: Number(setting("REDIS_PORT")) });
      await listener.subscribe(channels.conversation(chat));
      listener.on("message", (_channel, raw) => heard.push((JSON.parse(raw) as { event: { id: string } }).event.id));
      try {
        const fromOutside = (await outside(invitee, chat)).json<{ id: string }>().id;
        const fromInside = (await inside(host)).json<{ id: string }>().id;
        const panel = await withTicket(t, host.ticket, {
          method: "GET",
          url: `/api/v1/calls/${host.call?.callId ?? ""}/chat/messages`,
        });
        expect(panel.json<{ messages: { id: string }[] }>().messages.map((m) => m.id)).toContain(fromOutside);
        const screen = await caller(t)(invitee.token, "GET", `/api/v1/conversations/${chat}/messages`);
        expect(screen.json<{ messages: { id: string }[] }>().messages.map((m) => m.id)).toContain(fromInside);
        await expect.poll(() => heard).toEqual(expect.arrayContaining([fromOutside, fromInside]));
      } finally {
        await listener.quit();
      }
    },
  );

  it(
    "TC-F18-30 [AC-F18-10] during a call, Off stops everyone; In-meeting only keeps the chat inside the call",
    { timeout: 60_000 },
    async () => {
      const { owner, invitee, meetingId, host, chat } = await scheduledCall("during");
      const setMode = (chatMode: string) =>
        caller(t)(owner.token, "PATCH", `/api/v1/meetings/${meetingId}/options`, { chatMode });
      expect((await setMode("off")).statusCode).toBe(200);
      expect((await inside(host)).statusCode).toBe(403);
      expect(errorCode(await outside(invitee, chat))).toBe("CHAT_OFF");
      expect((await setMode("in_meeting")).statusCode).toBe(200);
      expect((await inside(host)).statusCode).toBe(200);
      // Outside the call the invitee neither reads nor writes while it runs (the chat isn't revealed).
      expect((await caller(t)(invitee.token, "GET", `/api/v1/conversations/${chat}/messages`)).statusCode).toBe(404);
      expect((await outside(invitee, chat)).statusCode).toBe(404);
      // The organizer is in the call, so they read it from the Chat screen too.
      expect((await caller(t)(owner.token, "GET", `/api/v1/conversations/${chat}/messages`)).statusCode).toBe(200);
    },
  );

  it(
    "TC-F18-31 [AC-F18-10] a reaction in a call is the person's own on the Chat screen; a guest's stays with the join",
    { timeout: 60_000 },
    async () => {
      const { owner, meetingId, host, chat } = await scheduledCall("mine");
      await caller(t)(owner.token, "PATCH", `/api/v1/meetings/${meetingId}/options`, { lobbyBypass: "everyone" });
      const details = await caller(t)(owner.token, "GET", `/api/v1/meetings/${meetingId}/schedule`);
      const { link, meetingNumber, passcode } =
        details.json<Pick<TestMeeting, "link" | "meetingNumber" | "passcode">>();
      const guest = await joined(
        t,
        { id: meetingId, workspaceId: "", organizer: owner, link, meetingNumber, passcode },
        undefined,
        { deviceKey: newDeviceKey() },
      );
      const messageId = (await inside(host)).json<{ id: string }>().id;
      for (const seat of [host, guest]) {
        const reacted = await withTicket(t, seat.ticket, {
          method: "POST",
          url: `/api/v1/calls/${seat.call?.callId ?? ""}/chat/messages/${messageId}/reactions`,
          payload: { emoji: "👍" },
        });
        expect(reacted.statusCode).toBe(204);
      }
      await withTicket(t, host.ticket, { method: "POST", url: `/api/v1/calls/${host.call?.callId ?? ""}/end` });

      const screen = await caller(t)(owner.token, "GET", `/api/v1/conversations/${chat}/messages/${messageId}`);
      const reactions = screen.json<{ reactions: { emoji: string; count: number; mine: boolean }[] }>().reactions;
      expect(reactions).toEqual([expect.objectContaining({ count: 2, mine: true })]);
      // Reacting again from the Chat screen doesn't add a second one; the edit of the call's message works.
      await caller(t)(owner.token, "POST", `/api/v1/conversations/${chat}/messages/${messageId}/reactions`, {
        emoji: "👍",
      });
      const again = await caller(t)(owner.token, "GET", `/api/v1/conversations/${chat}/messages/${messageId}`);
      expect(again.json<{ reactions: { count: number }[] }>().reactions[0]?.count).toBe(2);
      const edited = await caller(t)(owner.token, "PATCH", `/api/v1/conversations/${chat}/messages/${messageId}`, {
        body: TEXT,
      });
      expect(edited.statusCode).toBe(200);
      const accounts = await t.database.db.execute(
        sql`select (user_id is not null) as named from chat_reactions where message_id = ${messageId} order by named`,
      );
      expect(accounts.rows).toEqual([{ named: false }, { named: true }]);
    },
  );
});

describe("people invited by email", () => {
  it(
    "TC-F18-33 [AC-F18-12] get no chat before joining a call, and become chat people once they do",
    { timeout: 60_000 },
    async () => {
      const { owner, workspaceId } = await team(t, "by-email", 0);
      const outsider = await newPerson(t, "by-email-person");
      const meetingId = await scheduleMeeting(t, owner, workspaceId, [{ email: outsider.email }]);
      await caller(t)(owner.token, "PATCH", `/api/v1/meetings/${meetingId}/options`, { lobbyBypass: "everyone" });
      const chat = await chatOf(t, meetingId);
      const opens = async () =>
        (await caller(t)(outsider.token, "GET", `/api/v1/conversations/${chat}/messages`)).statusCode;
      expect(await opens()).toBe(404);
      const details = await caller(t)(owner.token, "GET", `/api/v1/meetings/${meetingId}/schedule`);
      const { link, meetingNumber, passcode } =
        details.json<Pick<TestMeeting, "link" | "meetingNumber" | "passcode">>();
      const meeting = { id: meetingId, workspaceId, organizer: owner, link, meetingNumber, passcode };
      const host = await joined(t, meeting, owner);
      await joined(t, meeting, outsider);
      await endCallFor(host);
      expect(await opens()).toBe(200);
    },
  );
});

async function endCallFor(host: Joined) {
  await withTicket(t, host.ticket, { method: "POST", url: `/api/v1/calls/${host.call?.callId ?? ""}/end` });
}
