// Meeting chat limits (F18 design.md 2.2, 2.4, 5; AC-F18-17): at most 1,000 people become chat people by
// getting into calls, also when two join at the same moment; a meeting chat holds 2 GB of files. Real routes and database. Own database;
// needs the local services.
import { randomUUID } from "node:crypto";
import { sql } from "drizzle-orm";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { bearer, startAuthTestApp, type AuthTestApp } from "../../test-support/auth-app.ts";
import { chatOf, chatPeople, scheduleMeeting, team } from "../../test-support/meeting-chat-setup.ts";
import { joined, meetingWithTeam } from "../../test-support/meetings-setup.ts";
import { PDF } from "../../test-support/sample-files.ts";
import { caller, errorCode } from "../../test-support/workspaces-setup.ts";
import { CHAT_FILE_BYTES } from "./chat-seat.ts";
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

describe("files in a meeting chat", () => {
  it(
    "TC-F18-43 [AC-F18-17] a meeting chat holds 2 GB of files, as a chat; F03's 500 MB no longer applies",
    { timeout: 60_000 },
    async () => {
      const { owner, workspaceId } = await team(t, "files", 0);
      const meetingId = await scheduleMeeting(t, owner, workspaceId, []);
      const chat = await chatOf(t, meetingId);
      const upload = () =>
        t.app.inject({
          method: "POST",
          url: `/api/v1/conversations/${chat}/attachments`,
          payload: Buffer.from(PDF),
          headers: {
            origin: "app://meetapp",
            "content-type": "application/octet-stream",
            "x-file-name": encodeURIComponent("notes.pdf"),
            ...bearer(owner.token),
          },
        });
      const stored = (bytes: number) =>
        t.database.db.execute(sql`
        insert into chat_attachments (workspace_id, meeting_id, conversation_id, uploader_user_id, file_name,
          media_type, size_bytes, storage_key, status)
        values (${workspaceId}, ${meetingId}, ${chat}, ${owner.id}, 'old.pdf', 'application/pdf', ${bytes},
          ${`test/${randomUUID()}`}, 'ready')`);
      // 600 MB already there: past F03's 500 MB, still fine for a chat.
      await stored(600 * 1024 * 1024);
      expect((await upload()).statusCode).toBe(200);
      // Up to just under 2 GB: the next file doesn't fit.
      await stored(CHAT_FILE_BYTES - 600 * 1024 * 1024 - 10);
      const full = await upload();
      expect(full.statusCode).toBe(409);
      expect(errorCode(full)).toBe("CHAT_MEETING_FILES_FULL");
    },
  );
});
