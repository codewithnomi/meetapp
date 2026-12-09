// A meeting chat across its calls (F18 design.md 2.2, 4.2; AC-F18-11): people who join by link get the
// chat with what was written before, and keep it after the call. Real routes and database. Own database;
// needs the local services.
import { randomUUID } from "node:crypto";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { startAuthTestApp, type AuthTestApp } from "../../test-support/auth-app.ts";
import { chatOf, TEXT } from "../../test-support/meeting-chat-setup.ts";
import { joined, meetingWithTeam, withTicket } from "../../test-support/meetings-setup.ts";
import { caller, newPerson } from "../../test-support/workspaces-setup.ts";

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
