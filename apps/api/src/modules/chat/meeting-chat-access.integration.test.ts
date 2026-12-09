// Losing a meeting chat (F18 design.md 2.2, 4.6; AC-F18-14–16): un-invited and un-named people, removal
// from a call, leaving the workspace, and external people who keep theirs. Real routes and database.
// Own database; needs the local services.
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { startAuthTestApp, type AuthTestApp } from "../../test-support/auth-app.ts";
import { chatOf, chatPeople, scheduleMeeting, setInvitees, team } from "../../test-support/meeting-chat-setup.ts";
import { joined, meetingWithTeam, withTicket, type TestMeeting } from "../../test-support/meetings-setup.ts";
import { caller, newPerson, seedWorkspace, type Person } from "../../test-support/workspaces-setup.ts";

let t: AuthTestApp;
beforeAll(async () => {
  t = await startAuthTestApp();
}, 60_000);
afterAll(async () => {
  await t.close();
}, 60_000);

const SLOW = { timeout: 60_000 };
/** What the person gets when they open the meeting's chat from the Chat screen. */
const opens = async (who: Person, meetingId: string) =>
  (await caller(t)(who.token, "GET", `/api/v1/conversations/${await chatOf(t, meetingId)}/messages`)).statusCode;

/** The scheduled meeting as the join helpers need it (link from its details). */
async function joinable(owner: Person, meetingId: string, workspaceId: string): Promise<TestMeeting> {
  const details = await caller(t)(owner.token, "GET", `/api/v1/meetings/${meetingId}/schedule`);
  const { link, meetingNumber, passcode } = details.json<{ link: string; meetingNumber: string; passcode: string }>();
  return { id: meetingId, workspaceId, link, meetingNumber, passcode, organizer: owner };
}

describe("losing the chat", () => {
  it(
    "TC-F18-37 [AC-F18-14] un-invited or un-named people lose it unless they were in a call; a new invite brings it back",
    SLOW,
    async () => {
      const { owner, members, workspaceId } = await team(t, "uninvite", 3);
      const [never, was, co] = members;
      if (!never || !was || !co) throw new Error("people missing");
      const meetingId = await scheduleMeeting(t, owner, workspaceId, [{ userId: never.id }, { userId: was.id }]);
      await caller(t)(owner.token, "PATCH", `/api/v1/meetings/${meetingId}/options`, { coOrganizerIds: [co.id] });
      const meeting = await joinable(owner, meetingId, workspaceId);
      await joined(t, meeting, was);

      await setInvitees(t, owner, meetingId, []);
      await caller(t)(owner.token, "PATCH", `/api/v1/meetings/${meetingId}/options`, { coOrganizerIds: [] });
      let rows = await chatPeople(t, meetingId);
      expect(rows.get(never.id)?.state).toBe("removed");
      expect(rows.get(co.id)?.state).toBe("removed");
      expect(rows.get(was.id)).toMatchObject({ state: "accepted", inCall: true });
      expect([await opens(never, meetingId), await opens(co, meetingId), await opens(was, meetingId)]).toEqual([
        404, 404, 200,
      ]);

      await setInvitees(t, owner, meetingId, [{ userId: never.id }]);
      rows = await chatPeople(t, meetingId);
      expect(rows.get(never.id)?.state).toBe("accepted");
      expect(await opens(never, meetingId)).toBe(200);
    },
  );

  it(
    "TC-F18-38 [AC-F18-15] removal from a call takes it, also from an invited member; leaving the workspace mid-call doesn't mark a call removal",
    SLOW,
    async () => {
      const { owner, members, workspaceId } = await team(t, "removal", 3);
      const [invited, walkIn, leaver] = members;
      if (!invited || !walkIn || !leaver) throw new Error("people missing");
      const meetingId = await scheduleMeeting(t, owner, workspaceId, [{ userId: invited.id }]);
      const meeting = await joinable(owner, meetingId, workspaceId);
      const host = await joined(t, meeting, owner);
      for (const person of [invited, walkIn]) {
        const seat = await joined(t, meeting, person);
        const removed = await withTicket(t, host.ticket, {
          method: "POST",
          url: `/api/v1/calls/${host.call?.callId ?? ""}/participants/${seat.attendanceId}/remove`,
        });
        expect(removed.statusCode).toBe(204);
      }
      await joined(t, meeting, leaver);
      expect((await caller(t)(leaver.token, "POST", `/api/v1/workspaces/${workspaceId}/leave`)).statusCode).toBe(204);

      const rows = await chatPeople(t, meetingId);
      expect(rows.get(invited.id)).toMatchObject({ state: "removed", removedFromCall: true });
      expect(rows.get(walkIn.id)).toMatchObject({ state: "removed", removedFromCall: true });
      expect(rows.get(leaver.id)).toMatchObject({ state: "removed", removedFromCall: false });
      for (const person of [invited, walkIn, leaver]) expect(await opens(person, meetingId)).toBe(404);
    },
  );

  it("TC-F18-39 [AC-F18-15] after a call removal, only a fresh invite gives the chat back", SLOW, async () => {
    const { owner, members, workspaceId } = await team(t, "fresh-invite", 1);
    const [invited] = members;
    if (!invited) throw new Error("member missing");
    const meetingId = await scheduleMeeting(t, owner, workspaceId, [{ userId: invited.id }]);
    const meeting = await joinable(owner, meetingId, workspaceId);
    const host = await joined(t, meeting, owner);
    const seat = await joined(t, meeting, invited);
    await withTicket(t, host.ticket, {
      method: "POST",
      url: `/api/v1/calls/${host.call?.callId ?? ""}/participants/${seat.attendanceId}/remove`,
    });
    // Still invited: an update that keeps them invited isn't a fresh invite.
    await setInvitees(t, owner, meetingId, [{ userId: invited.id }]);
    expect((await chatPeople(t, meetingId)).get(invited.id)?.state).toBe("removed");
    // Taken off the invitees and invited again: the chat is back.
    await setInvitees(t, owner, meetingId, []);
    await setInvitees(t, owner, meetingId, [{ userId: invited.id }]);
    expect((await chatPeople(t, meetingId)).get(invited.id)).toMatchObject({
      state: "accepted",
      removedFromCall: false,
    });
  });

  it(
    "TC-F18-40 [AC-F18-16] leaving the workspace takes its meeting chats, invited and attended; other workspaces' stay",
    SLOW,
    async () => {
      const { owner, members, workspaceId } = await team(t, "leave", 1);
      const [member] = members;
      if (!member) throw new Error("member missing");
      const invitedTo = await scheduleMeeting(t, owner, workspaceId, [{ userId: member.id }]);
      const attended = await joinable(owner, await scheduleMeeting(t, owner, workspaceId, []), workspaceId);
      await joined(t, attended, member);
      // A meeting in another workspace where they are a member too.
      const otherOwner = await newPerson(t, "leave-other");
      const otherWorkspace = await seedWorkspace(t, [
        [otherOwner, "owner"],
        [member, "member"],
      ]);
      const elsewhere = await scheduleMeeting(t, otherOwner, otherWorkspace, [{ userId: member.id }]);

      expect((await caller(t)(member.token, "POST", `/api/v1/workspaces/${workspaceId}/leave`)).statusCode).toBe(204);
      expect((await chatPeople(t, invitedTo)).get(member.id)?.state).toBe("removed");
      expect((await chatPeople(t, attended.id)).get(member.id)?.state).toBe("removed");
      expect((await chatPeople(t, elsewhere)).get(member.id)?.state).toBe("accepted");
      expect([
        await opens(member, invitedTo),
        await opens(member, attended.id),
        await opens(member, elsewhere),
      ]).toEqual([404, 404, 200]);
    },
  );

  it("TC-F18-41 [AC-F18-16] an external person keeps the chat when a member leaves the workspace", SLOW, async () => {
    const { meeting, organizer, members } = await meetingWithTeam(t, "keeps", 1, { lobbyBypass: "everyone" });
    const [member] = members;
    if (!member) throw new Error("member missing");
    const outsider = await newPerson(t, "keeps-outsider");
    await joined(t, meeting, organizer);
    await joined(t, meeting, member);
    await joined(t, meeting, outsider);
    expect((await caller(t)(member.token, "POST", `/api/v1/workspaces/${meeting.workspaceId}/leave`)).statusCode).toBe(
      204,
    );
    const rows = await chatPeople(t, meeting.id);
    expect(rows.get(member.id)?.state).toBe("removed");
    expect(rows.get(outsider.id)).toMatchObject({ state: "accepted", external: true });
    expect(await opens(outsider, meeting.id)).toBe(200);
  });
});
