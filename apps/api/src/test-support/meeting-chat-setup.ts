// Helpers for the F18 meeting chat tests: a team with a scheduled meeting, and the meeting's chat
// people rows as the database holds them (design.md 2.2).
import { sql } from "drizzle-orm";
import type { AuthTestApp } from "./auth-app.ts";
import { caller, newPerson, seedWorkspace, type Person } from "./workspaces-setup.ts";

export interface ChatPersonRow {
  userId: string;
  state: string;
  external: boolean;
  inCall: boolean;
  removedFromCall: boolean;
}

/** The meeting chat's rows, by person. */
export async function chatPeople(t: AuthTestApp, meetingId: string): Promise<Map<string, ChatPersonRow>> {
  const result = await t.database.db.execute(sql`
    select m.user_id as "userId", m.state, m.external, m.in_call_at is not null as "inCall",
      m.removed_from_call_at is not null as "removedFromCall"
    from conversation_members m join conversations c on c.id = m.conversation_id
    where c.meeting_id = ${meetingId}`);
  return new Map((result.rows as unknown as ChatPersonRow[]).map((row) => [row.userId, row]));
}

const HOUR = 60 * 60 * 1000;

/** A company workspace: an owner and `memberCount` members. */
export async function team(t: AuthTestApp, label: string, memberCount: number) {
  const owner = await newPerson(t, `${label}-owner`);
  const members = await Promise.all(
    Array.from({ length: memberCount }, (_, i) => newPerson(t, `${label}-m${String(i)}`)),
  );
  const workspaceId = await seedWorkspace(t, [
    [owner, "owner"],
    ...members.map((m): [Person, "member"] => [m, "member"]),
  ]);
  return { owner, members, workspaceId };
}

/** A daily meeting starting tomorrow, scheduled by `owner` with these invitees. */
export async function scheduleMeeting(t: AuthTestApp, owner: Person, workspaceId: string, invitees: object[]) {
  const start = new Date(Math.ceil((Date.now() + 24 * HOUR) / HOUR) * HOUR);
  const made = await caller(t)(owner.token, "POST", `/api/v1/workspaces/${workspaceId}/scheduled-meetings`, {
    title: "Weekly planning",
    invitees,
    startsAt: start.toISOString(),
    endsAt: new Date(start.getTime() + HOUR / 2).toISOString(),
    allDay: false,
    timeZone: "UTC",
    repeat: { kind: "daily" },
    description: "",
  });
  if (made.statusCode !== 201) throw new Error(`schedule answered ${String(made.statusCode)}: ${made.body}`);
  return made.json<{ meetingId: string }>().meetingId;
}

/** Changes the series' invitees (Send update). */
export async function setInvitees(t: AuthTestApp, owner: Person, meetingId: string, invitees: object[]) {
  const answer = await caller(t)(owner.token, "PATCH", `/api/v1/meetings/${meetingId}/schedule`, {
    scope: "series",
    invitees,
  });
  if (answer.statusCode !== 200) throw new Error(`update answered ${String(answer.statusCode)}: ${answer.body}`);
}

/** A short message body. */
export const TEXT = { v: 1, blocks: [{ type: "paragraph", content: [{ type: "text", text: "hello" }] }] };

/** The meeting's chat conversation id. */
export async function chatOf(t: AuthTestApp, meetingId: string): Promise<string> {
  const result = await t.database.db.execute(sql`select id from conversations where meeting_id = ${meetingId}`);
  const [row] = result.rows as { id: string }[];
  if (!row) throw new Error("no meeting chat");
  return row.id;
}
