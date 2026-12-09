// F18 fill-in step (design.md 2.3): meeting chats from before F18 get their chat people, in batches of
// meetings, at server start. Only chats with no chat people yet are looked at, and every insert skips
// rows that exist, so it is safe to stop and run again. Database access only.
import type { Database } from "@meetapp/db";
import { sql, type SQL } from "drizzle-orm";

/** Meeting chats per step, so one step never holds a long lock. */
const FILL_MEETINGS = 500;

/** The next meeting chats without any chat people, after `after` (keyset order by id). */
async function nextBatch(db: Database, after: string): Promise<string[]> {
  const result = await db.execute(sql`
    select c.id from conversations c
    where c.kind = 'meeting' and c.id > ${after}
      and not exists (select 1 from conversation_members m where m.conversation_id = c.id)
    order by c.id limit ${FILL_MEETINGS}`);
  return (result.rows as { id: string }[]).map((row) => row.id);
}

/** Someone who is a member of the chat's workspace now. */
const isMember = (userId: SQL) =>
  sql`exists (select 1 from workspace_members wm where wm.workspace_id = c.workspace_id and wm.user_id = ${userId})`;

/** Fills one batch: call removals first, so they win over every other reason. */
async function fillBatch(db: Database, ids: string[]): Promise<void> {
  const batch = sql`c.id in (${sql.join(
    ids.map((id) => sql`${id}`),
    sql`, `,
  )})`;
  // Removed from a call by an organizer: no chat until invited again (AC-F18-15).
  await db.execute(sql`
    insert into conversation_members (conversation_id, user_id, workspace_id, state, removed_from_call_at, left_at)
    select distinct on (c.id, a.user_id) c.id, a.user_id, c.workspace_id, 'removed'::conversation_member_state, a.left_at, a.left_at
    from conversations c join call_attendances a on a.meeting_id = c.meeting_id
    where ${batch} and a.user_id is not null and a.status = 'removed' and a.acted_by is not null
    order by c.id, a.user_id, a.left_at desc
    on conflict (conversation_id, user_id) do nothing`);
  // In a call: members still in the workspace, and people who were external then (AC-F18-11, 16).
  await db.execute(sql`
    insert into conversation_members (conversation_id, user_id, workspace_id, state, external, in_call_at)
    select c.id, a.user_id, c.workspace_id, 'accepted'::conversation_member_state, not ${isMember(sql`a.user_id`)}, min(a.admitted_at)
    from conversations c join call_attendances a on a.meeting_id = c.meeting_id
    where ${batch} and a.user_id is not null and a.admitted_at is not null
    group by c.id, a.user_id, c.workspace_id
    having ${isMember(sql`a.user_id`)} or bool_and(a.participant_group = 'external')
    on conflict (conversation_id, user_id) do nothing`);
  // The organizer, co-organizers and invited members who are still workspace members (AC-F18-01).
  await db.execute(sql`
    insert into conversation_members (conversation_id, user_id, workspace_id, state)
    select distinct c.id, p.user_id, c.workspace_id, 'accepted'::conversation_member_state
    from conversations c join (
      select id as meeting_id, organizer_id as user_id from meetings
      union select meeting_id, user_id from meeting_co_organizers
      union select meeting_id, user_id from meeting_invitees where user_id is not null
    ) p on p.meeting_id = c.meeting_id
    where ${batch} and ${isMember(sql`p.user_id`)}
    on conflict (conversation_id, user_id) do nothing`);
}

/** Fills every meeting chat that has no chat people yet; returns how many chats it looked at. */
export async function fillMeetingChatPeople(db: Database): Promise<number> {
  let after = "00000000-0000-0000-0000-000000000000";
  let looked = 0;
  for (;;) {
    const ids = await nextBatch(db, after);
    if (ids.length === 0) return looked;
    await fillBatch(db, ids);
    looked += ids.length;
    after = ids.at(-1) ?? after;
    if (ids.length < FILL_MEETINGS) return looked;
  }
}
