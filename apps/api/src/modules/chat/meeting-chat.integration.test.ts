// Writing in a meeting chat from the Chat screen (F18 T5; design.md 3, 4.1): chat people outside a call
// with the setting On or Off, one chat per series, and a repeated send. Real routes and database. Own
// database; needs the local services.
import { randomUUID } from "node:crypto";
import { sql } from "drizzle-orm";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { startAuthTestApp, type AuthTestApp } from "../../test-support/auth-app.ts";
import { chatOf, scheduleMeeting, team, TEXT } from "../../test-support/meeting-chat-setup.ts";
import { joined, meetingWithTeam, withTicket, type TestMeeting } from "../../test-support/meetings-setup.ts";
import { caller, errorCode, type Person } from "../../test-support/workspaces-setup.ts";

let t: AuthTestApp;
beforeAll(async () => {
  t = await startAuthTestApp();
}, 60_000);
afterAll(async () => {
  await t.close();
}, 60_000);

const SLOW = { timeout: 60_000 };
const at = (conversationId: string, rest = "") => `/api/v1/conversations/${conversationId}${rest}`;
const send = (who: Person, conversationId: string, clientId = randomUUID()) =>
  caller(t)(who.token, "POST", at(conversationId, "/messages"), { clientId, body: TEXT });
const setMode = (who: Person, meetingId: string, chatMode: string) =>
  caller(t)(who.token, "PATCH", `/api/v1/meetings/${meetingId}/options`, { chatMode });

/** Ends the meeting's running call for everyone. */
async function endCall(host: Awaited<ReturnType<typeof joined>>) {
  await withTicket(t, host.ticket, { method: "POST", url: `/api/v1/calls/${host.call?.callId ?? ""}/end` });
}

describe("chat setting On, outside a call", () => {
  it(
    "TC-F18-11 [AC-F18-01] organizer, co-organizer, invitee and an earlier attendee all write; only organizers pin; no polls",
    SLOW,
    async () => {
      const { owner, members, workspaceId } = await team(t, "on", 3);
      const [co, invitee, attendee] = members;
      if (!co || !invitee || !attendee) throw new Error("people missing");
      const meetingId = await scheduleMeeting(t, owner, workspaceId, [{ userId: invitee.id }]);
      await caller(t)(owner.token, "PATCH", `/api/v1/meetings/${meetingId}/options`, { coOrganizerIds: [co.id] });
      const details = await caller(t)(owner.token, "GET", `/api/v1/meetings/${meetingId}/schedule`);
      const meeting = { id: meetingId, workspaceId, organizer: owner, ...pick(details.json()) };
      const host = await joined(t, meeting, owner);
      await joined(t, meeting, attendee);
      await endCall(host);
      const chat = await chatOf(t, meetingId);

      for (const person of [owner, co, invitee, attendee]) {
        const sent = await send(person, chat);
        expect(sent.statusCode, person.email).toBe(200);
        const id = sent.json<{ id: string }>().id;
        const edited = await caller(t)(person.token, "PATCH", at(chat, `/messages/${id}`), { body: TEXT });
        expect(edited.statusCode).toBe(200);
        expect(
          (await caller(t)(person.token, "POST", at(chat, `/messages/${id}/reactions`), { emoji: "👍" })).statusCode,
        ).toBe(204);
        expect((await caller(t)(person.token, "DELETE", at(chat, `/messages/${id}`))).statusCode).toBe(204);
      }
      const page = await caller(t)(invitee.token, "GET", at(chat, "/messages"));
      expect(page.statusCode).toBe(200);
      const kept = (await send(owner, chat)).json<{ id: string }>().id;
      expect((await caller(t)(co.token, "POST", at(chat, "/pins"), { messageId: kept })).statusCode).toBe(204);
      expect((await caller(t)(invitee.token, "POST", at(chat, "/pins"), { messageId: kept })).statusCode).toBe(404);
      const poll = {
        clientId: randomUUID(),
        question: "Lunch?",
        options: ["Yes", "No"],
        multiple: false,
        anonymous: false,
      };
      expect((await caller(t)(owner.token, "POST", at(chat, "/polls"), poll)).statusCode).toBe(404);
    },
  );

  it(
    "TC-F18-11 [AC-F18-01] Meet now and link meetings: people who were in the call keep writing after it",
    SLOW,
    async () => {
      const { meeting, organizer, members } = await meetingWithTeam(t, "on-link", 1);
      const [member] = members;
      if (!member) throw new Error("member missing");
      const host = await joined(t, meeting, organizer);
      await joined(t, meeting, member);
      await endCall(host);
      expect((await send(member, await chatOf(t, meeting.id))).statusCode).toBe(200);
    },
  );

  it("TC-F18-12 [AC-F18-01] every answer, Declined included, keeps the chat", SLOW, async () => {
    const { owner, members, workspaceId } = await team(t, "answers", 4);
    const meetingId = await scheduleMeeting(
      t,
      owner,
      workspaceId,
      members.map((m) => ({ userId: m.id })),
    );
    const answers = ["accepted", "tentative", "declined"];
    for (const [index, answer] of answers.entries()) {
      const who = members[index];
      if (!who) throw new Error("member missing");
      await caller(t)(who.token, "PUT", `/api/v1/meetings/${meetingId}/schedule/answer`, { answer, scope: "series" });
    }
    const chat = await chatOf(t, meetingId);
    for (const person of members) expect((await send(person, chat)).statusCode).toBe(200);
  });
});

describe("chat setting Off, outside a call", () => {
  it("TC-F18-13 [AC-F18-02] people read but can't write; the organizer can still remove a message", SLOW, async () => {
    const { owner, members, workspaceId } = await team(t, "off", 1);
    const [invitee] = members;
    if (!invitee) throw new Error("member missing");
    const meetingId = await scheduleMeeting(t, owner, workspaceId, [{ userId: invitee.id }]);
    const chat = await chatOf(t, meetingId);
    const mine = (await send(invitee, chat)).json<{ id: string }>().id;
    const theirs = (await send(owner, chat)).json<{ id: string }>().id;
    expect((await setMode(owner, meetingId, "off")).statusCode).toBe(200);

    expect((await caller(t)(invitee.token, "GET", at(chat, "/messages"))).statusCode).toBe(200);
    for (const attempt of [
      send(invitee, chat),
      caller(t)(invitee.token, "POST", at(chat, `/messages/${mine}/reactions`), { emoji: "👍" }),
      caller(t)(invitee.token, "PATCH", at(chat, `/messages/${mine}`), { body: TEXT }),
      caller(t)(invitee.token, "DELETE", at(chat, `/messages/${mine}`)),
    ]) {
      const answer = await attempt;
      expect(answer.statusCode).toBe(403);
      expect(errorCode(answer)).toBe("CHAT_OFF");
    }
    expect((await caller(t)(owner.token, "DELETE", at(chat, `/messages/${mine}`))).statusCode).toBe(204);
    expect((await caller(t)(owner.token, "DELETE", at(chat, `/messages/${theirs}`))).statusCode).toBe(204);
  });
});

describe("one chat for a series", () => {
  it("TC-F18-16 [AC-F18-04] every call of a series uses one chat; the setting in force now applies", SLOW, async () => {
    const { owner, members, workspaceId } = await team(t, "series", 1);
    const [invitee] = members;
    if (!invitee) throw new Error("member missing");
    const meetingId = await scheduleMeeting(t, owner, workspaceId, [{ userId: invitee.id }]);
    const details = await caller(t)(owner.token, "GET", `/api/v1/meetings/${meetingId}/schedule`);
    const meeting = { id: meetingId, workspaceId, organizer: owner, ...pick(details.json()) };
    const chat = await chatOf(t, meetingId);
    // Two calls of the series, the first ending with chat Off, then turned On between them.
    const first = await joined(t, meeting, owner);
    expect((await setMode(owner, meetingId, "off")).statusCode).toBe(200);
    await endCall(first);
    expect((await setMode(owner, meetingId, "on")).statusCode).toBe(200);
    expect((await send(invitee, chat)).statusCode).toBe(200);
    const second = await joined(t, meeting, owner);
    await endCall(second);
    expect(await chatOf(t, meetingId)).toBe(chat);
    const count = await t.database.db.execute(
      sql`select count(*)::int as n from conversations where meeting_id = ${meetingId}`,
    );
    expect(count.rows).toEqual([{ n: 1 }]);
  });
});

describe("sending again", () => {
  it("TC-F18-44 [AC-F18-19] the same message sent twice is saved once", SLOW, async () => {
    const { owner, workspaceId } = await team(t, "twice", 0);
    const meetingId = await scheduleMeeting(t, owner, workspaceId, []);
    const chat = await chatOf(t, meetingId);
    const clientId = randomUUID();
    const first = await send(owner, chat, clientId);
    const again = await send(owner, chat, clientId);
    expect(again.json<{ id: string }>().id).toBe(first.json<{ id: string }>().id);
    const count = await t.database.db.execute(
      sql`select count(*)::int as n from chat_messages where conversation_id = ${chat} and kind <> 'system'`,
    );
    expect(count.rows).toEqual([{ n: 1 }]);
  });
});

function pick(details: { link: string; meetingNumber: string; passcode: string }) {
  return {
    link: details.link,
    meetingNumber: details.meetingNumber,
    passcode: details.passcode,
  } satisfies Partial<TestMeeting>;
}

describe("chat setting In-meeting only, outside a call", () => {
  it(
    "TC-F18-14 [AC-F18-03] organizers read but don't write; invitees and earlier attendees get nothing",
    SLOW,
    async () => {
      const { owner, members, workspaceId } = await team(t, "in-meeting", 2);
      const [invitee, attendee] = members;
      if (!invitee || !attendee) throw new Error("people missing");
      const meetingId = await scheduleMeeting(t, owner, workspaceId, [{ userId: invitee.id }]);
      const details = await caller(t)(owner.token, "GET", `/api/v1/meetings/${meetingId}/schedule`);
      const meeting = { id: meetingId, workspaceId, organizer: owner, ...pick(details.json()) };
      const host = await joined(t, meeting, owner);
      await joined(t, meeting, attendee);
      await endCall(host);
      const chat = await chatOf(t, meetingId);
      expect((await setMode(owner, meetingId, "in_meeting")).statusCode).toBe(200);

      expect((await caller(t)(owner.token, "GET", at(chat, "/messages"))).statusCode).toBe(200);
      const refused = await send(owner, chat);
      expect(refused.statusCode).toBe(403);
      expect(errorCode(refused)).toBe("CHAT_IN_MEETING_ONLY");
      for (const person of [invitee, attendee]) {
        expect((await caller(t)(person.token, "GET", at(chat, "/messages"))).statusCode).toBe(404);
        expect((await send(person, chat)).statusCode).toBe(404);
      }
    },
  );
});

describe("changing the setting outside a call", () => {
  it(
    "TC-F18-17 [AC-F18-04] [AC-F18-05] organizer and co-organizer change it for the whole meeting; the note is saved and shown",
    SLOW,
    async () => {
      const { owner, members, workspaceId } = await team(t, "setting", 2);
      const [co, invitee] = members;
      if (!co || !invitee) throw new Error("people missing");
      const meetingId = await scheduleMeeting(t, owner, workspaceId, [{ userId: invitee.id }]);
      await caller(t)(owner.token, "PATCH", `/api/v1/meetings/${meetingId}/options`, { coOrganizerIds: [co.id] });
      const chat = await chatOf(t, meetingId);
      expect((await setMode(owner, meetingId, "off")).statusCode).toBe(200);
      expect((await setMode(co, meetingId, "on")).statusCode).toBe(200);
      expect((await setMode(owner, meetingId, "in_meeting")).statusCode).toBe(200);
      const notes = await t.database.db.execute(
        sql`select system->>'mode' as mode from chat_messages where conversation_id = ${chat} and kind = 'system'
        order by created_at`,
      );
      expect(notes.rows).toEqual([{ mode: "off" }, { mode: "on" }, { mode: "in_meeting" }]);
      const first = await t.database.db.execute(sql`select first_message_at from conversations where id = ${chat}`);
      expect(first.rows).toEqual([{ first_message_at: null }]);
    },
  );

  it("TC-F18-18 [AC-F18-05] [AC-F18-13] only organizers change it, and not on a cancelled meeting", SLOW, async () => {
    const { owner, members, workspaceId } = await team(t, "setting-who", 1);
    const [invitee] = members;
    if (!invitee) throw new Error("member missing");
    const meetingId = await scheduleMeeting(t, owner, workspaceId, [{ userId: invitee.id }]);
    expect((await setMode(invitee, meetingId, "off")).statusCode).toBe(404);
    await caller(t)(owner.token, "POST", `/api/v1/meetings/${meetingId}/schedule/cancel`, { scope: "series" });
    expect((await setMode(owner, meetingId, "off")).statusCode).toBe(404);
    const mode = await t.database.db.execute(sql`select chat_mode from meetings where id = ${meetingId}`);
    expect(mode.rows).toEqual([{ chat_mode: "on" }]);
  });
});
