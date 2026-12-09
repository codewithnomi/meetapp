// The F14 fill (design.md 4, "order of the change"; D065): meeting chat rows written before F14 get their
// conversation, in batches, while new messages keep arriving; nothing is lost and a re-run changes nothing.
// The F18 fill (design.md 2.3): meeting chats from before F18 get their chat people.
import { randomUUID } from "node:crypto";
import { sql } from "drizzle-orm";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { startAuthTestApp, testEmail, type AuthTestApp } from "../../test-support/auth-app.ts";
import { chatPeople, scheduleMeeting, team } from "../../test-support/meeting-chat-setup.ts";
import { joined, newDeviceKey, roomOfFive, withTicket, type TestMeeting } from "../../test-support/meetings-setup.ts";
import { caller, newPerson } from "../../test-support/workspaces-setup.ts";

let t: AuthTestApp;
beforeAll(async () => {
  t = await startAuthTestApp();
}, 60_000);
afterAll(async () => {
  await t.close();
}, 60_000);

const OLD_MESSAGES = 12_000;
const TEXT = { v: 1, blocks: [{ type: "paragraph", content: [{ type: "text", text: "new" }] }] };

const count = async (query: ReturnType<typeof sql>) =>
  Number(((await t.database.db.execute(query)).rows[0] as { n: string }).n);
const withoutConversation = () =>
  count(sql`
    select (select count(*) from chat_messages where conversation_id is null and meeting_id is not null)
      + (select count(*) from chat_events where conversation_id is null and meeting_id is not null)
      + (select count(*) from chat_pins where conversation_id is null and meeting_id is not null)
      + (select count(*) from chat_polls where conversation_id is null and meeting_id is not null)
      + (select count(*) from chat_attachments where conversation_id is null and meeting_id is not null) as n`);

describe("filling conversations", { timeout: 180_000 }, () => {
  it("TC-F14-78 [AC-F14-28] old rows get their conversation in batches, while messages keep coming; a re-run changes nothing", async () => {
    const r = await roomOfFive(t, "fill");
    // Rows as F03 wrote them before F14: a meeting, but no conversation.
    await t.database.db.execute(sql`
      insert into chat_messages (meeting_id, workspace_id, sender_attendance_id, sender_name, sender_group, kind,
        plain_text, client_id)
      select ${r.meeting.id}, ${r.meeting.workspaceId}, ${r.host.attendanceId}, 'Example person', 'member', 'text',
        'old ' || g, gen_random_uuid()
      from generate_series(1, ${OLD_MESSAGES}) g`);
    await t.database.db.execute(sql`
      insert into chat_events (meeting_id, workspace_id, seq, type, payload)
      select ${r.meeting.id}, ${r.meeting.workspaceId}, 100000 + g, 'message_created', '{}'::jsonb
      from generate_series(1, 50) g`);
    const before = await count(sql`select count(*) as n from chat_messages where meeting_id = ${r.meeting.id}`);
    expect(await withoutConversation()).toBeGreaterThanOrEqual(OLD_MESSAGES);

    const sending = Promise.all(
      Array.from({ length: 5 }, () =>
        withTicket(t, r.host.ticket, {
          method: "POST",
          url: `/api/v1/calls/${r.callId}/chat/messages`,
          payload: { clientId: randomUUID(), body: TEXT },
        }),
      ),
    );
    const filled = await t.accounts.chatUpkeep.fillConversations();
    const sent = (await sending).filter((answer) => answer.statusCode === 200).length;

    expect(filled).toBeGreaterThanOrEqual(OLD_MESSAGES);
    expect(await withoutConversation()).toBe(0);
    const after = await count(sql`select count(*) as n from chat_messages where meeting_id = ${r.meeting.id}`);
    expect(after).toBe(before + sent);
    // One conversation per meeting, and the re-run has nothing left to do.
    expect(await count(sql`select count(*) as n from conversations where meeting_id = ${r.meeting.id}`)).toBe(1);
    expect(await t.accounts.chatUpkeep.fillConversations()).toBe(0);
  });
});

describe("filling chat people (F18)", { timeout: 120_000 }, () => {
  it("TC-F18-08 [AC-F18-06] [AC-F18-14] [AC-F18-15] [AC-F18-16] meetings from before F18 get their chat people; a re-run changes nothing", async () => {
    const { owner, members, workspaceId } = await team(t, "fill-people", 4);
    const [invited, attendee, removed, former] = members;
    if (!invited || !attendee || !removed || !former) throw new Error("people missing");
    const outsider = await newPerson(t, "fill-people-outsider");
    const meetingId = await scheduleMeeting(t, owner, workspaceId, [
      { userId: invited.id },
      { email: testEmail("fill-people-email") },
    ]);
    const details = await caller(t)(owner.token, "GET", `/api/v1/meetings/${meetingId}/schedule`);
    const { link, meetingNumber, passcode } = details.json<Pick<TestMeeting, "link" | "meetingNumber" | "passcode">>();
    const meeting = { id: meetingId, workspaceId, organizer: owner, link, meetingNumber, passcode };
    await caller(t)(owner.token, "PATCH", `/api/v1/meetings/${meetingId}/options`, { lobbyBypass: "everyone" });
    const host = await joined(t, meeting, owner);
    await joined(t, meeting, attendee);
    await joined(t, meeting, former);
    await joined(t, meeting, outsider);
    await joined(t, meeting, undefined, { deviceKey: newDeviceKey() });
    const seat = await joined(t, meeting, removed);
    await withTicket(t, host.ticket, {
      method: "POST",
      url: `/api/v1/calls/${host.call?.callId ?? ""}/participants/${seat.attendanceId}/remove`,
    });
    // As before F18: no chat people, and one attendee has since left the workspace (no F18 step ran).
    await t.database.db.execute(sql`
      delete from conversation_members where conversation_id in
        (select id from conversations where meeting_id = ${meetingId})`);
    await t.database.db.execute(
      sql`delete from workspace_members where workspace_id = ${workspaceId} and user_id = ${former.id}`,
    );

    expect(await t.accounts.chatUpkeep.fillChatPeople()).toBeGreaterThanOrEqual(1);
    const rows = await chatPeople(t, meetingId);
    expect(Object.fromEntries([...rows.values()].map((r) => [r.userId, [r.state, r.external, r.inCall]]))).toEqual({
      [owner.id]: ["accepted", false, true],
      [invited.id]: ["accepted", false, false],
      [attendee.id]: ["accepted", false, true],
      [outsider.id]: ["accepted", true, true],
      [removed.id]: ["removed", false, false],
    });
    expect(rows.get(removed.id)?.removedFromCall).toBe(true);
    // A second run looks at nothing new and changes nothing.
    expect(await t.accounts.chatUpkeep.fillChatPeople()).toBe(0);
    expect(await chatPeople(t, meetingId)).toEqual(rows);
  });
});
