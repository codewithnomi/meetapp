# @meetapp/db

## What it is
The database: table definitions (Drizzle), migrations, feature flags and sample data.

| File | What it is |
|---|---|
| `src/schema/` (re-exported by `src/schema.ts`) | The tables, one file per area (`auth.ts`, `workspaces.ts`, `flags.ts`, shared `columns.ts`): `feature_flags`; Better Auth's `user`, `session`, `account`, `verification`; `workspaces` (with `allow_guests` since F02), `workspace_members`, `invitations`, `join_requests`, `member_removals`; F02 (`meetings.ts`): `meetings`, `meeting_co_organizers`, `livekit_events`; calls (`calls.ts`, F02/F15): `calls` and `call_attendances`, each belonging to a meeting or (F15) a chat (`conversation_id`, `calls.media`); F15 (`call-rings.ts`): `call_rings`; `user.ringtone`, `user.ring_volume` (migration `0009_chat_calls`); F03 (`chat.ts`): meeting chat; F14 (`conversations.ts`): `conversations`, `conversation_members`, `conversation_reads`, `chat_blocks`, `chat_request_cooldowns`.; F13 (`scheduling.ts`, migrations 0011–0013): `meeting_schedules`, `meeting_occurrence_changes`, `meeting_invitees`, `meeting_invitee_answers`, `reminder_dismissals`, the `scheduled` meeting kind and `user.notify_invites`; F18 (migration `0014_meeting_chat_people`): meeting chats' chat people as `conversation_members` rows with `in_call_at` and `removed_from_call_at`, and `conversations.first_message_at` |
| `migrations/` | SQL files that build the database step by step. Never edit an existing one. |
| `src/migrate.ts` | `runMigrations(url)`: applies new migrations, skips ones already applied. |
| `src/flags.ts` | Read and switch feature flags; `isValidFlagKey`. |
| `src/seed.ts`, `src/seed-people.ts` | Sample data for local development (no real personal data): flags, four example accounts and "Example team". |

## Run it
From the project root:
- `pnpm seed` adds the sample data, `pnpm seed:clear` removes it.
- `pnpm flag list` shows the feature flags; `pnpm flag <key> on|off` switches one.
- To change the database, use the `db-migration` skill: edit `src/schema.ts`, then `pnpm --filter @meetapp/db db:generate`, and review the SQL.

## Test it
`src/flags.test.ts` runs in `pnpm test:unit`; `src/database.integration.test.ts` and `src/accounts.integration.test.ts` run with `pnpm test:integration` against a fresh throwaway database. Both are part of `pnpm test`.
