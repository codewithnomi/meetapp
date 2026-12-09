// Meeting chats on the live line (F18 T7; design.md 4.2): a line follows a meeting chat only while the
// person may read it, In-meeting only puts nothing on the line, losing the chat refreshes the line at
// once, and every line re-reads what it follows each minute. Real database and Redis. Own database;
// needs the local services.
import { EventEmitter } from "node:events";
import { randomUUID } from "node:crypto";
import type { WebSocket } from "@fastify/websocket";
import { Redis } from "ioredis";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { startAuthTestApp, type AuthTestApp } from "../../test-support/auth-app.ts";
import { setting } from "../../test-support/integration.ts";
import { chatOf, scheduleMeeting, setInvitees, team, TEXT } from "../../test-support/meeting-chat-setup.ts";
import { joined, withTicket, type Joined, type TestMeeting } from "../../test-support/meetings-setup.ts";
import { caller, type Person } from "../../test-support/workspaces-setup.ts";
import { createLineHub } from "../chats/chats-line.ts";
import { channels } from "../chats/chats-live.ts";

let t: AuthTestApp;
let listener: Redis;
const heard: { channel: string; raw: string }[] = [];
beforeAll(async () => {
  t = await startAuthTestApp();
  listener = new Redis({ host: "127.0.0.1", port: Number(setting("REDIS_PORT")) });
  await listener.psubscribe("meetapp:chats:*");
  listener.on("pmessage", (_pattern, channel, raw) => heard.push({ channel, raw }));
}, 60_000);
afterAll(async () => {
  await listener.quit();
  await t.close();
}, 60_000);

const SLOW = { timeout: 60_000 };
const follows = async (who: Person, chat: string) =>
  (await t.accounts.chatsLine.conversationsOf(who.id)).includes(chat);

async function meetingWithCall(label: string, chatMode: string) {
  const { owner, members, workspaceId } = await team(t, label, 2);
  const [invitee, other] = members;
  if (!invitee || !other) throw new Error("people missing");
  const meetingId = await scheduleMeeting(t, owner, workspaceId, [{ userId: invitee.id }]);
  await caller(t)(owner.token, "PATCH", `/api/v1/meetings/${meetingId}/options`, { chatMode });
  const details = await caller(t)(owner.token, "GET", `/api/v1/meetings/${meetingId}/schedule`);
  const { link, meetingNumber, passcode } = details.json<Pick<TestMeeting, "link" | "meetingNumber" | "passcode">>();
  const meeting: TestMeeting = { id: meetingId, workspaceId, organizer: owner, link, meetingNumber, passcode };
  return { owner, invitee, other, meeting, chat: await chatOf(t, meetingId) };
}
const endCall = (host: Joined) =>
  withTicket(t, host.ticket, { method: "POST", url: `/api/v1/calls/${host.call?.callId ?? ""}/end` });

describe("In-meeting only on the live line", () => {
  it(
    "TC-F18-15 [AC-F18-03] [AC-F18-10] an invitee outside the call follows nothing and hears nothing; joining and the call's end change that",
    SLOW,
    async () => {
      const { owner, invitee, meeting, chat } = await meetingWithCall("line-inmeeting", "in_meeting");
      // No call: only the organizer follows it.
      expect(await follows(owner, chat)).toBe(true);
      expect(await follows(invitee, chat)).toBe(false);
      const host = await joined(t, meeting, owner);
      expect(await follows(invitee, chat)).toBe(false);
      const sent = await withTicket(t, host.ticket, {
        method: "POST",
        url: `/api/v1/calls/${host.call?.callId ?? ""}/chat/messages`,
        payload: { clientId: randomUUID(), body: TEXT },
      });
      expect(sent.statusCode).toBe(200);
      await new Promise((resolve) => setTimeout(resolve, 300));
      // Nothing of the call's chat goes on the conversation's channel.
      expect(heard.filter((h) => h.channel === channels.conversation(chat))).toEqual([]);
      await joined(t, meeting, invitee);
      expect(await follows(invitee, chat)).toBe(true);
      await endCall(host);
      expect(await follows(invitee, chat)).toBe(false);
      expect(await follows(owner, chat)).toBe(true);
    },
  );
});

describe("losing the chat on the live line", () => {
  it(
    "TC-F18-61 [AC-F18-14] [AC-F18-15] [AC-F18-16] un-invited, removed from a call, or gone from the workspace: the line stops following",
    SLOW,
    async () => {
      const uninvited = await meetingWithCall("line-uninvite", "on");
      expect(await follows(uninvited.invitee, uninvited.chat)).toBe(true);
      await setInvitees(t, uninvited.owner, uninvited.meeting.id, []);
      expect(await follows(uninvited.invitee, uninvited.chat)).toBe(false);

      const removed = await meetingWithCall("line-removed", "on");
      const host = await joined(t, removed.meeting, removed.owner);
      const seat = await joined(t, removed.meeting, removed.invitee);
      await withTicket(t, host.ticket, {
        method: "POST",
        url: `/api/v1/calls/${host.call?.callId ?? ""}/participants/${seat.attendanceId}/remove`,
      });
      expect(await follows(removed.invitee, removed.chat)).toBe(false);
      // Their open lines are told to re-read at once (within 2 seconds).
      await expect
        .poll(() => heard.some((h) => h.channel === channels.user(removed.invitee.id) && h.raw.includes("refresh")))
        .toBe(true);

      const leaving = await meetingWithCall("line-leave", "on");
      await caller(t)(leaving.invitee.token, "POST", `/api/v1/workspaces/${leaving.meeting.workspaceId}/leave`);
      expect(await follows(leaving.invitee, leaving.chat)).toBe(false);
    },
  );

  it("TC-F18-61 [AC-F18-14] a lost refresh message is made up for within a minute", SLOW, async () => {
    let clock = 0;
    let chats = ["00000000-0000-4000-8000-0000000000f1"];
    const hub = createLineHub({
      ...t.accounts.chatsLine,
      now: () => clock,
      conversationsOf: () => Promise.resolve(chats),
    });
    const socket = Object.assign(new EventEmitter(), {
      OPEN: 1,
      readyState: 1,
      send: () => undefined,
      close: () => undefined,
      ping: () => undefined,
    });
    const { members } = await team(t, "line-net", 1);
    const [person] = members;
    if (!person) throw new Error("member missing");
    await hub.open(socket as unknown as WebSocket, person.id, () => Promise.resolve(true));
    const following = (hub as unknown as { following: Map<string, Set<unknown>> }).following;
    expect(following.get(channels.conversation(chats[0] ?? ""))?.size).toBe(1);
    // The chat is gone but no refresh arrives; a minute later the line re-reads anyway.
    const gone = chats[0] ?? "";
    chats = [];
    clock = 61_000;
    await expect.poll(() => following.get(channels.conversation(gone))?.size ?? 0, { timeout: 3000 }).toBe(0);
    await hub.close();
  });
});
