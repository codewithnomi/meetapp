// The Calendar's Chat button and recent meetings (F18 design.md 4.4; AC-F18-01, 03): the meeting details
// name the chat only when the caller may open it now; recent meetings carry the chat to open. Real routes
// and database. Own database; needs the local services.
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { startAuthTestApp, type AuthTestApp } from "../../test-support/auth-app.ts";
import { chatOf, scheduleMeeting, team } from "../../test-support/meeting-chat-setup.ts";
import { joined, withTicket, type TestMeeting } from "../../test-support/meetings-setup.ts";
import { caller, type Person } from "../../test-support/workspaces-setup.ts";

let t: AuthTestApp;
beforeAll(async () => {
  t = await startAuthTestApp();
}, 60_000);
afterAll(async () => {
  await t.close();
}, 60_000);

const chatIdFor = async (who: Person, meetingId: string) =>
  (await caller(t)(who.token, "GET", `/api/v1/meetings/${meetingId}/schedule`)).json<{ chatId: string | null }>()
    .chatId;

describe("the Calendar's chat and recent meetings", () => {
  it(
    "TC-F18-45 [AC-F18-01] [AC-F18-03] chatId only for people who may open the chat now; recent meetings name the chat",
    { timeout: 60_000 },
    async () => {
      const { owner, members, workspaceId } = await team(t, "cal-chat", 2);
      const [invitee, other] = members;
      if (!invitee || !other) throw new Error("people missing");
      const meetingId = await scheduleMeeting(t, owner, workspaceId, [{ userId: invitee.id }]);
      const chat = await chatOf(t, meetingId);
      expect(await chatIdFor(invitee, meetingId)).toBe(chat);
      expect(await chatIdFor(owner, meetingId)).toBe(chat);
      await caller(t)(owner.token, "PATCH", `/api/v1/meetings/${meetingId}/options`, { chatMode: "in_meeting" });
      expect(await chatIdFor(invitee, meetingId)).toBeNull();
      expect(await chatIdFor(owner, meetingId)).toBe(chat);
      await caller(t)(owner.token, "PATCH", `/api/v1/meetings/${meetingId}/options`, { chatMode: "on" });

      const details = await caller(t)(owner.token, "GET", `/api/v1/meetings/${meetingId}/schedule`);
      const { link, meetingNumber, passcode } =
        details.json<Pick<TestMeeting, "link" | "meetingNumber" | "passcode">>();
      const meeting = { id: meetingId, workspaceId, organizer: owner, link, meetingNumber, passcode };
      const host = await joined(t, meeting, owner);
      await joined(t, meeting, invitee);
      await withTicket(t, host.ticket, { method: "POST", url: `/api/v1/calls/${host.call?.callId ?? ""}/end` });
      const recent = await caller(t)(invitee.token, "GET", "/api/v1/me/meeting-chats");
      expect(recent.json<{ meetings: { id: string; conversationId: string }[] }>().meetings).toEqual([
        expect.objectContaining({ id: meetingId, conversationId: chat }),
      ]);
    },
  );
});
