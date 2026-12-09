// A stopped meeting's chat (F18 design.md 2.4, 4.6; AC-F18-13): cancelling the series or a single
// meeting, or the organizer leaving, makes the chat read-only for everyone at once; cancelling one
// occurrence changes nothing. Real routes, database and Redis. Own database; needs the local services.
import { randomUUID } from "node:crypto";
import { Redis } from "ioredis";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { startAuthTestApp, type AuthTestApp } from "../../test-support/auth-app.ts";
import { setting } from "../../test-support/integration.ts";
import { chatOf, scheduleMeeting, team, TEXT } from "../../test-support/meeting-chat-setup.ts";
import { caller, errorCode, type Person } from "../../test-support/workspaces-setup.ts";
import { channels } from "../chats/chats-live.ts";

let t: AuthTestApp;
let listener: Redis;
const heard: { channel: string; raw: string }[] = [];
beforeAll(async () => {
  t = await startAuthTestApp();
  listener = new Redis({ host: "127.0.0.1", port: Number(setting("REDIS_PORT")) });
  await listener.psubscribe(channels.user("*"));
  listener.on("pmessage", (_pattern, channel, raw) => heard.push({ channel, raw }));
}, 60_000);
afterAll(async () => {
  await listener.quit();
  await t.close();
}, 60_000);

const SLOW = { timeout: 60_000 };
const write = (who: Person, chat: string) =>
  caller(t)(who.token, "POST", `/api/v1/conversations/${chat}/messages`, { clientId: randomUUID(), body: TEXT });
const toldChanged = (who: Person, chat: string) =>
  expect
    .poll(() =>
      heard.some((h) => h.channel === channels.user(who.id) && h.raw.includes(chat) && h.raw.includes("changed")),
    )
    .toBe(true);

async function setUp(label: string) {
  const { owner, members, workspaceId } = await team(t, label, 1);
  const [ana] = members;
  if (!ana) throw new Error("member missing");
  const meetingId = await scheduleMeeting(t, owner, workspaceId, [{ userId: ana.id }]);
  const chat = await chatOf(t, meetingId);
  expect((await write(ana, chat)).statusCode).toBe(200);
  return { owner, ana, workspaceId, meetingId, chat };
}

describe("a stopped meeting's chat", () => {
  it(
    "TC-F18-34 [AC-F18-13] cancelling the series makes it read-only for everyone, who are told at once",
    SLOW,
    async () => {
      const { owner, ana, meetingId, chat } = await setUp("stop-series");
      await caller(t)(owner.token, "POST", `/api/v1/meetings/${meetingId}/schedule/cancel`, { scope: "series" });
      await toldChanged(ana, chat);
      for (const who of [owner, ana]) {
        expect((await caller(t)(who.token, "GET", `/api/v1/conversations/${chat}/messages`)).statusCode).toBe(200);
        const refused = await write(who, chat);
        expect(refused.statusCode).toBe(403);
        expect(errorCode(refused)).toBe("CHAT_MEETING_CANCELLED");
      }
    },
  );

  it("TC-F18-35 [AC-F18-13] cancelling one occurrence changes nothing in the chat", SLOW, async () => {
    const { owner, ana, meetingId, chat } = await setUp("stop-one");
    const details = await caller(t)(owner.token, "GET", `/api/v1/meetings/${meetingId}/schedule`);
    const startsAt = details.json<{ startsAt: string }>().startsAt;
    const cancelled = await caller(t)(owner.token, "POST", `/api/v1/meetings/${meetingId}/schedule/cancel`, {
      scope: "occurrence",
      originalStart: startsAt,
    });
    expect(cancelled.statusCode).toBe(200);
    expect((await write(ana, chat)).statusCode).toBe(200);
  });

  it(
    "TC-F18-36 [AC-F18-13] the organizer leaving the workspace stops the chat for everyone at once",
    SLOW,
    async () => {
      const { members, workspaceId } = await team(t, "stop-left", 2);
      const [organizer, ben] = members;
      if (!organizer || !ben) throw new Error("people missing");
      const meetingId = await scheduleMeeting(t, organizer, workspaceId, [{ userId: ben.id }]);
      const chat = await chatOf(t, meetingId);
      expect((await write(ben, chat)).statusCode).toBe(200);
      expect((await caller(t)(organizer.token, "POST", `/api/v1/workspaces/${workspaceId}/leave`)).statusCode).toBe(
        204,
      );
      await toldChanged(ben, chat);
      const refused = await write(ben, chat);
      expect(refused.statusCode).toBe(403);
      expect(errorCode(refused)).toBe("CHAT_MEETING_CANCELLED");
    },
  );
});
