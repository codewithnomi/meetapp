// Meeting chat security (F18 T5; design.md 4.1, 6; D099): only the named routes accept meeting chats,
// outsiders get the same 404, workspaces stay apart, F14's sending limit applies, and a setting change or
// a cancel can't slip in between the check and the save. Real routes and database. Own database; needs
// the local services.
import { randomUUID } from "node:crypto";
import { meetingSchedules, meetings } from "@meetapp/db";
import { eq, sql } from "drizzle-orm";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { startAuthTestApp, type AuthTestApp } from "../../test-support/auth-app.ts";
import { chatOf, scheduleMeeting, team, TEXT } from "../../test-support/meeting-chat-setup.ts";
import { freshWindow } from "../../test-support/meetings-setup.ts";
import { caller, errorCode, newPerson, seedWorkspace, type Person } from "../../test-support/workspaces-setup.ts";
import { createChatRepository, MeetingChatClosedError } from "./chat.repository.ts";

let t: AuthTestApp;
beforeAll(async () => {
  t = await startAuthTestApp();
}, 60_000);
afterAll(async () => {
  await t.close();
}, 60_000);

const SLOW = { timeout: 60_000 };
const at = (conversationId: string, rest = "") => `/api/v1/conversations/${conversationId}${rest}`;
type Ask = [method: "GET" | "POST" | "PUT" | "PATCH" | "DELETE", path: string, body?: object];

describe("routes for meeting chats", () => {
  it("TC-F18-58 [AC-F18-05] group-only and call routes answer 404; the named routes work", SLOW, async () => {
    const { owner, members, workspaceId } = await team(t, "sweep", 1);
    const [invitee] = members;
    if (!invitee) throw new Error("member missing");
    const meetingId = await scheduleMeeting(t, owner, workspaceId, [{ userId: invitee.id }]);
    const chat = await chatOf(t, meetingId);
    const message = await caller(t)(owner.token, "POST", at(chat, "/messages"), { clientId: randomUUID(), body: TEXT });
    const messageId = message.json<{ id: string }>().id;
    const pollId = randomUUID();
    const refused: Ask[] = [
      ["POST", at(chat, "/calls"), { media: "video" }],
      ["GET", at(chat, "/call")],
      [
        "POST",
        at(chat, "/polls"),
        { clientId: randomUUID(), question: "Q?", options: ["A", "B"], multiple: false, anonymous: false },
      ],
      ["POST", at(chat, `/polls/${pollId}/vote`), { optionIds: [randomUUID()] }],
      ["POST", at(chat, `/polls/${pollId}/close`)],
      ["GET", at(chat, "/members")],
      ["POST", at(chat, "/members"), { userIds: [invitee.id] }],
      ["DELETE", at(chat, `/members/${invitee.id}`)],
      ["PATCH", at(chat), { name: "Renamed" }],
      ["POST", at(chat, "/leave")],
      ["POST", at(chat, "/accept")],
      ["POST", at(chat, "/decline"), { block: false }],
    ];
    for (const [method, path, body] of refused) {
      const answer = await caller(t)(owner.token, method, path, body);
      expect(answer.statusCode, `${method} ${path}`).toBe(404);
    }
    const accepted: Ask[] = [
      ["GET", at(chat, "/messages")],
      ["GET", at(chat, `/messages/${messageId}`)],
      ["GET", at(chat, "/events?after=0")],
      ["PATCH", at(chat, `/messages/${messageId}`), { body: TEXT }],
      ["POST", at(chat, `/messages/${messageId}/reactions`), { emoji: "👍" }],
      ["DELETE", at(chat, `/messages/${messageId}/reactions/${encodeURIComponent("👍")}`)],
      ["POST", at(chat, "/pins"), { messageId }],
      ["GET", at(chat, "/pins")],
      ["DELETE", at(chat, `/pins/${messageId}`)],
      ["GET", at(chat, "/gif-settings")],
      ["DELETE", at(chat, `/messages/${messageId}`)],
    ];
    for (const [method, path, body] of accepted) {
      const answer = await caller(t)(owner.token, method, path, body);
      expect(answer.statusCode, `${method} ${path}: ${answer.body}`).toBeLessThan(300);
    }
  });

  it(
    "TC-F18-59 [AC-F18-03] [AC-F18-12] a member who isn't a chat person, a wrong id and a random id get the same 404",
    SLOW,
    async () => {
      const { owner, members, workspaceId } = await team(t, "outsider", 1);
      const [stranger] = members;
      if (!stranger) throw new Error("member missing");
      const meetingId = await scheduleMeeting(t, owner, workspaceId, []);
      const chat = await chatOf(t, meetingId);
      await caller(t)(owner.token, "PATCH", `/api/v1/meetings/${meetingId}/options`, { chatMode: "off" });
      const bodies = new Set<string>();
      for (const id of [chat, randomUUID()]) {
        for (const [method, path, body] of [
          ["GET", at(id, "/messages")],
          ["POST", at(id, "/messages"), { clientId: randomUUID(), body: TEXT }],
          ["GET", at(id, "/pins")],
          ["GET", at(id, "/gif-settings")],
        ] as Ask[]) {
          const answer = await caller(t)(stranger.token, method, path, body);
          expect(answer.statusCode, `${method} ${path}`).toBe(404);
          bodies.add(JSON.stringify({ code: errorCode(answer) }));
        }
      }
      // Same answer every time: nothing says the chat exists, or that chat is Off.
      expect([...bodies]).toEqual([JSON.stringify({ code: "NOT_FOUND" })]);
    },
  );

  it(
    "TC-F18-60 [AC-F18-08] [AC-F18-16] a chat person of one workspace's meeting can't reach another workspace's",
    SLOW,
    async () => {
      const both = await newPerson(t, "both");
      const ownerA = await newPerson(t, "both-a");
      const ownerB = await newPerson(t, "both-b");
      const a = await seedWorkspace(t, [
        [ownerA, "owner"],
        [both, "member"],
      ]);
      const b = await seedWorkspace(t, [
        [ownerB, "owner"],
        [both, "member"],
      ]);
      const chatA = await chatOf(t, await scheduleMeeting(t, ownerA, a, [{ userId: both.id }]));
      const chatB = await chatOf(t, await scheduleMeeting(t, ownerB, b, []));
      expect((await caller(t)(both.token, "GET", at(chatA, "/messages"))).statusCode).toBe(200);
      expect((await caller(t)(both.token, "GET", at(chatB, "/messages"))).statusCode).toBe(404);
    },
  );
});

describe("limits and races", () => {
  it("TC-F18-65 [AC-F18-09] F14's sending limit applies outside a call", SLOW, async () => {
    const { owner, workspaceId } = await team(t, "limit", 0);
    const chat = await chatOf(t, await scheduleMeeting(t, owner, workspaceId, []));
    await freshWindow(10_000, 5_000);
    const sends = (who: Person) =>
      caller(t)(who.token, "POST", at(chat, "/messages"), { clientId: randomUUID(), body: TEXT });
    const answers = [];
    for (let i = 0; i < 11; i++) answers.push(await sends(owner));
    expect(answers.slice(0, 10).every((a) => a.statusCode === 200)).toBe(true);
    expect(answers[10]?.statusCode).toBe(429);
  });

  it(
    "TC-F18-66 [AC-F18-05] [AC-F18-19] the save itself refuses a message once chat is Off or the meeting cancelled",
    SLOW,
    async () => {
      const { owner, workspaceId } = await team(t, "race", 0);
      const meetingId = await scheduleMeeting(t, owner, workspaceId, []);
      const chat = await chatOf(t, meetingId);
      const repository = createChatRepository(t.database.db);
      const outsideMessage = () => ({
        workspaceId,
        meetingId,
        conversationId: chat,
        callId: null,
        senderAttendanceId: null,
        senderUserId: owner.id,
        senderName: "Test Person",
        senderGroup: "member" as const,
        kind: "text" as const,
        plainText: "hello",
        clientId: randomUUID(),
      });
      // What a send whose check passed just before the change would save.
      await t.database.db.update(meetings).set({ chatMode: "off" }).where(eq(meetings.id, meetingId));
      await expect(repository.insertMessage(outsideMessage(), "message_created")).rejects.toMatchObject({
        reason: "chat_off",
      });
      await t.database.db.update(meetings).set({ chatMode: "on" }).where(eq(meetings.id, meetingId));
      await t.database.db
        .update(meetingSchedules)
        .set({ cancelledAt: new Date() })
        .where(eq(meetingSchedules.meetingId, meetingId));
      const refused = repository.insertMessage(outsideMessage(), "message_created");
      await expect(refused).rejects.toBeInstanceOf(MeetingChatClosedError);
      await expect(refused).rejects.toMatchObject({ reason: "cancelled" });
      const saved = await t.database.db.execute(
        sql`select count(*)::int as n from chat_messages where conversation_id = ${chat} and kind <> 'system'`,
      );
      expect(saved.rows).toEqual([{ n: 0 }]);
    },
  );
});

describe("data and other readers", () => {
  it("TC-F18-63 [AC-F18-12] the chat's AI reader is only for people who were in the meeting", SLOW, async () => {
    const { owner, members, workspaceId } = await team(t, "ai", 1);
    const [invitee] = members;
    if (!invitee) throw new Error("member missing");
    const meetingId = await scheduleMeeting(t, owner, workspaceId, [{ userId: invitee.id }]);
    await expect(t.accounts.chatAfter.chatForAi(invitee.id, meetingId)).rejects.toMatchObject({ status: 404 });
  });

  it(
    "TC-F18-64 [AC-F18-14] the export lists meeting chats; an expired link doesn't close the chat; deleting the meeting deletes it",
    SLOW,
    async () => {
      const { owner, members, workspaceId } = await team(t, "data", 1);
      const [invitee] = members;
      if (!invitee) throw new Error("member missing");
      const meetingId = await scheduleMeeting(t, owner, workspaceId, [{ userId: invitee.id }]);
      const chat = await chatOf(t, meetingId);
      await caller(t)(invitee.token, "PATCH", at(chat, "/me"), { muted: true });
      const exported = await t.accounts.chatUpkeep.exportFor(invitee.id);
      expect(exported.meetingChats).toEqual([expect.objectContaining({ conversationId: chat, muted: true })]);

      await t.database.db
        .update(meetings)
        .set({ expiresAt: new Date(Date.now() - 24 * 60 * 60 * 1000) })
        .where(eq(meetings.id, meetingId));
      const sent = await caller(t)(invitee.token, "POST", at(chat, "/messages"), {
        clientId: randomUUID(),
        body: TEXT,
      });
      expect(sent.statusCode).toBe(200);
      const expiry = await t.database.db.execute(
        sql`select expires_at < now() as past from meetings where id = ${meetingId}`,
      );
      expect(expiry.rows).toEqual([{ past: true }]);

      await t.database.db.delete(meetings).where(eq(meetings.id, meetingId));
      const left = await t.database.db.execute(sql`select count(*)::int as n from conversations where id = ${chat}`);
      expect(left.rows).toEqual([{ n: 0 }]);
    },
  );
});
