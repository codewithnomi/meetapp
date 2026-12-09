// Meeting chat limits (F18 design.md 2.2, 5; AC-F18-17): at most 1,000 people become chat people by
// getting into calls, also when two join at the same moment. Real routes and database. Own database;
// needs the local services.
import { sql } from "drizzle-orm";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { startAuthTestApp, type AuthTestApp } from "../../test-support/auth-app.ts";
import { chatPeople } from "../../test-support/meeting-chat-setup.ts";
import { joined, meetingWithTeam } from "../../test-support/meetings-setup.ts";
import { caller } from "../../test-support/workspaces-setup.ts";
import { CHAT_PEOPLE_FROM_CALLS } from "./meeting-people.repository.ts";

let t: AuthTestApp;
beforeAll(async () => {
  t = await startAuthTestApp();
}, 60_000);
afterAll(async () => {
  await t.close();
}, 60_000);

describe("the 1,000 chat people from calls", () => {
  it(
    "TC-F18-42 [AC-F18-17] two parallel joins at 999 add exactly one; invited people and co-organizers don't count",
    { timeout: 90_000 },
    async () => {
      const { meeting, organizer, members } = await meetingWithTeam(t, "cap", 4);
      const [co, first, second, third] = members;
      if (!co || !first || !second || !third) throw new Error("people missing");
      // A co-organizer (a row without a call) and 999 people who were in calls (the organizer is one).
      await caller(t)(organizer.token, "PATCH", `/api/v1/meetings/${meeting.id}/options`, { coOrganizerIds: [co.id] });
      await joined(t, meeting, organizer);
      await t.database.db.execute(sql`
      with people as (
        insert into "user" (id, name, email)
        select gen_random_uuid(), 'Example person', 'cap-' || gen_random_uuid() || '@example.test'
        from generate_series(1, ${CHAT_PEOPLE_FROM_CALLS - 2})
        returning id)
      insert into conversation_members (conversation_id, user_id, workspace_id, state, in_call_at)
      select c.id, people.id, c.workspace_id, 'accepted', now()
      from people, conversations c where c.meeting_id = ${meeting.id}`);
      const fromCalls = async () => [...(await chatPeople(t, meeting.id)).values()].filter((row) => row.inCall).length;
      expect(await fromCalls()).toBe(CHAT_PEOPLE_FROM_CALLS - 1);

      const both = await Promise.all([joined(t, meeting, first), joined(t, meeting, second)]);
      expect(both.map((seat) => seat.status)).toEqual(["admitted", "admitted"]);
      const rows = await chatPeople(t, meeting.id);
      expect([rows.has(first.id), rows.has(second.id)].filter(Boolean)).toHaveLength(1);
      expect(await fromCalls()).toBe(CHAT_PEOPLE_FROM_CALLS);

      // The next person is in the call (F03's chat there) but doesn't become a chat person.
      expect((await joined(t, meeting, third)).status).toBe("admitted");
      expect((await chatPeople(t, meeting.id)).has(third.id)).toBe(false);
      expect((await chatPeople(t, meeting.id)).get(co.id)).toMatchObject({ state: "accepted", inCall: false });
    },
  );
});
