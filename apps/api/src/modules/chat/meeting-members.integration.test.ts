// A meeting chat's chat people as stored rows (F18 T3; design.md 2.2): who gets a row when a meeting is
// made, people are invited or named co-organizer, and when they get into a call, and who never does.
// Real routes and database. Own database; needs the local services.
import { callAttendances, workspaceMembers } from "@meetapp/db";
import { and, eq, sql } from "drizzle-orm";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { startAuthTestApp, testEmail, type AuthTestApp } from "../../test-support/auth-app.ts";
import { chatPeople, scheduleMeeting, setInvitees, team } from "../../test-support/meeting-chat-setup.ts";
import { joined, meetingWithTeam, newDeviceKey, withTicket, type Joined } from "../../test-support/meetings-setup.ts";
import { caller, newPerson, type Person } from "../../test-support/workspaces-setup.ts";

let t: AuthTestApp;
beforeAll(async () => {
  t = await startAuthTestApp();
}, 60_000);
afterAll(async () => {
  await t.close();
}, 60_000);

const SLOW = { timeout: 60_000 };
const setCoOrganizers = (organizer: Person, meetingId: string, coOrganizerIds: string[]) =>
  caller(t)(organizer.token, "PATCH", `/api/v1/meetings/${meetingId}/options`, { coOrganizerIds });
const admitAll = (host: Joined) =>
  withTicket(t, host.ticket, {
    method: "POST",
    url: `/api/v1/calls/${host.call?.callId ?? ""}/lobby/admit`,
    payload: { all: true },
  });

describe("chat people on create, invite and co-organizer changes", () => {
  it(
    "TC-F18-09 [AC-F18-06] [AC-F18-14] the organizer at creation; invitees and co-organizers; removal keeps people with another reason",
    SLOW,
    async () => {
      const { owner, members, workspaceId } = await team(t, "rows", 4);
      const [ana, ben, cy, dee] = members;
      if (!ana || !ben || !cy || !dee) throw new Error("people missing");

      // Meet now and link meetings: the organizer, and the conversation exists before any call.
      for (const kind of ["meet_now", "link"]) {
        const made = await caller(t)(owner.token, "POST", `/api/v1/workspaces/${workspaceId}/meetings`, { kind });
        const rows = await chatPeople(t, made.json<{ id: string }>().id);
        expect([...rows.values()]).toEqual([
          { userId: owner.id, state: "accepted", external: false, inCall: false, removedFromCall: false },
        ]);
      }

      // Scheduled: organizer and invited members; an email invitee gets nothing.
      const meetingId = await scheduleMeeting(t, owner, workspaceId, [
        { userId: ana.id },
        { userId: ben.id },
        { email: testEmail("rows-outside") },
      ]);
      let rows = await chatPeople(t, meetingId);
      expect([...rows.keys()].sort()).toEqual([owner.id, ana.id, ben.id].sort());
      expect([...rows.values()].every((row) => row.state === "accepted")).toBe(true);

      // Co-organizers become chat people; Ben is also named co-organizer.
      expect((await setCoOrganizers(owner, meetingId, [cy.id, ben.id])).statusCode).toBe(200);
      expect((await chatPeople(t, meetingId)).get(cy.id)?.state).toBe("accepted");

      // Ana and Ben are no longer invited: Ana loses the chat, Ben keeps it as co-organizer.
      await setInvitees(t, owner, meetingId, [{ userId: dee.id }]);
      rows = await chatPeople(t, meetingId);
      expect(rows.get(ana.id)?.state).toBe("removed");
      expect(rows.get(ben.id)?.state).toBe("accepted");
      expect(rows.get(dee.id)?.state).toBe("accepted");

      // Un-naming Cy (never invited, never in a call) takes the chat away; inviting Ana again brings it back.
      expect((await setCoOrganizers(owner, meetingId, [ben.id])).statusCode).toBe(200);
      await setInvitees(t, owner, meetingId, [{ userId: dee.id }, { userId: ana.id }]);
      rows = await chatPeople(t, meetingId);
      expect(rows.get(cy.id)?.state).toBe("removed");
      expect(rows.get(ana.id)).toMatchObject({ state: "accepted", removedFromCall: false });
    },
  );
});

describe("chat people from calls", () => {
  it(
    "TC-F18-10 [AC-F18-11] direct join, lobby admission and rejoin add the person once; external is worked out then",
    SLOW,
    async () => {
      const { meeting, organizer, members } = await meetingWithTeam(t, "into-call", 2);
      const [member, leaver] = members;
      if (!member || !leaver) throw new Error("people missing");
      const outsider = await newPerson(t, "into-call-outsider");

      // Direct join (workspace members skip the lobby).
      const host = await joined(t, meeting, organizer);
      const first = await joined(t, meeting, member);
      let rows = await chatPeople(t, meeting.id);
      expect(rows.get(organizer.id)).toMatchObject({ state: "accepted", inCall: true, external: false });
      expect(rows.get(member.id)).toMatchObject({ state: "accepted", inCall: true, external: false });

      // Lobby admission: an external person waits, then is let in.
      const waiting = await joined(t, meeting, outsider);
      expect(waiting.status).toBe("waiting");
      expect((await chatPeople(t, meeting.id)).has(outsider.id)).toBe(false);
      expect((await admitAll(host)).statusCode).toBe(200);
      expect((await chatPeople(t, meeting.id)).get(outsider.id)).toMatchObject({ state: "accepted", external: true });

      // Rejoin after a dropped connection: still one row, in_call_at kept.
      const inCallAt = async () =>
        (await t.database.db.execute(sql`select in_call_at from conversation_members where user_id = ${member.id}`))
          .rows;
      const before = await inCallAt();
      await t.database.db
        .update(callAttendances)
        .set({ status: "left", leftReason: "dropped", leftAt: new Date() })
        .where(eq(callAttendances.id, first.attendanceId));
      const rejoin = await withTicket(t, first.ticket, {
        method: "POST",
        url: `/api/v1/attendances/${first.attendanceId}/rejoin`,
      });
      expect(rejoin.statusCode).toBe(200);
      expect(before).toHaveLength(1);
      expect(await inCallAt()).toEqual(before);

      // A former member who comes back by link is external now.
      await joined(t, meeting, leaver);
      await t.database.db
        .delete(workspaceMembers)
        .where(and(eq(workspaceMembers.workspaceId, meeting.workspaceId), eq(workspaceMembers.userId, leaver.id)));
      await joined(t, meeting, leaver);
      expect((await admitAll(host)).statusCode).toBe(200);
      rows = await chatPeople(t, meeting.id);
      expect(rows.get(leaver.id)).toMatchObject({ state: "accepted", external: true, inCall: true });
    },
  );

  it(
    "TC-F18-10 [AC-F18-15] someone a call removal took the chat from gets no row change when let in again",
    SLOW,
    async () => {
      const { meeting, organizer, members } = await meetingWithTeam(t, "removed-again", 1, { lobbyBypass: "everyone" });
      const [member] = members;
      if (!member) throw new Error("member missing");
      const host = await joined(t, meeting, organizer);
      const person = await joined(t, meeting, member);
      const removed = await withTicket(t, host.ticket, {
        method: "POST",
        url: `/api/v1/calls/${host.call?.callId ?? ""}/participants/${person.attendanceId}/remove`,
      });
      expect(removed.statusCode).toBe(204);
      expect((await chatPeople(t, meeting.id)).get(member.id)).toMatchObject({
        state: "removed",
        removedFromCall: true,
      });
      // Back through the lobby: in the call, but the chat stays gone (AC-F18-15).
      expect((await joined(t, meeting, member)).status).toBe("waiting");
      expect((await admitAll(host)).statusCode).toBe(200);
      expect((await chatPeople(t, meeting.id)).get(member.id)).toMatchObject({
        state: "removed",
        removedFromCall: true,
      });
    },
  );
});

describe("people who never get a row", () => {
  it("TC-F18-62 [AC-F18-12] email invitees and guests never become chat people", SLOW, async () => {
    const { owner, members, workspaceId } = await team(t, "never", 1);
    const [ana] = members;
    if (!ana) throw new Error("member missing");
    const meetingId = await scheduleMeeting(t, owner, workspaceId, [{ email: testEmail("never-a") }]);
    await setInvitees(t, owner, meetingId, [{ email: testEmail("never-b") }, { userId: ana.id }]);
    expect([...(await chatPeople(t, meetingId)).keys()].sort()).toEqual([owner.id, ana.id].sort());

    const { meeting, organizer } = await meetingWithTeam(t, "never-guest", 0, { lobbyBypass: "everyone" });
    await joined(t, meeting, organizer);
    const guest = await joined(t, meeting, undefined, { deviceKey: newDeviceKey() });
    expect(guest.status).toBe("admitted");
    expect([...(await chatPeople(t, meeting.id)).keys()]).toEqual([organizer.id]);
  });
});
