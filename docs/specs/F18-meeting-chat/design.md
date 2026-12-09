---
feature: F18
title: Meeting chat before and after
status: approved
updated: 2026-12-08
---

# F18 Meeting chat before and after: Design (HOW)

## Summary (plain English)
Today a meeting's chat has no member list: the server works out who may read it from who was in the call. F18 gives every meeting chat a **stored list of its chat people**, kept in the same table as a group chat's members (F14). People are added when they are invited, named co-organizer or let into a call, and taken off when they lose the chat. One new rules table decides what chat people may do outside a call (chat setting, cancelled meeting, outside chat off, In-meeting only). Meeting chats get their **own seat and their own short list of allowed actions**, so F14's group-only tools (chat calls, polls, member lists, add people, rename, leave) stay closed to them. The live line follows a meeting chat only while the person may read it at that moment, so "In-meeting only" never leaks. During a call nothing changes for the people in it; messages now also travel between the call and the people outside it. No new service, library or cost (D099).

## 1. Screens / user flow
The existing F14 chat and F13 details screens, with new texts only (no new component, no design-system change):
1. **Calendar → meeting details → Chat** (AC-F18-01, 03, 07): shown when the details answer has `chatId` (4.4). Opens the Chat screen on that chat. The details are fetched again when the meeting changes (live `calendar` news already does this), so the button follows the chat setting.
2. **Chat screen, meeting chat** (AC-F18-01, 02, 03, 07, 08, 09, 13, 19, 20): opens like a group chat (`ConversationPane`'s chat path; the read-only `MeetingConversation`/`usePastChat` path is removed) with the calendar picture and the meeting's title. Header menu: pin, mute, hide (no members, Add people, rename, leave, call buttons). Organizers and co-organizers get the message menu's **Remove** (`moderate`). Empty chat: the hint "Messages here are seen by everyone invited and everyone who joins the meeting." When the person may not write, a note replaces the message box: "Chat is turned off for this meeting" (Off), "Chat is limited to the meeting" (In-meeting only, organizers outside a call), "This meeting was cancelled." (stopped), or F14's outside-chat-off note (external people, AC-F18-08). No poll button outside a call.
3. **Meetings screen → recent meetings → Open chat** (AC-F18-01): opens the Chat screen on that chat (F03's separate read-only view, `RecentMeetings`' `PastChat`, is removed).
4. **Call → Chat panel** (AC-F18-10): same look; shows messages written from the Chat screen too, and now marks what was seen as read, so the chat isn't all unread after the call.

## 2. Data stored (migration 0014, then a fill-in step)

### 2.1 Schema change (migration 0014, columns only)
- `conversation_members.in_call_at` (nullable time): first time the person got into a call of this meeting. Keeps the chat in their list with no messages (AC-F18-06) and keeps the chat when they're no longer invited (AC-F18-14).
- `conversation_members.removed_from_call_at` (nullable time): a call removal took the chat away (AC-F18-15). While set, later joins and lobby admissions don't give it back; a fresh invite clears it.
- `conversations.first_message_at` (nullable time): first message that isn't an app note (setting notes, "left" notes and call notes don't count). Used by the list filter and the first-message `added` news (AC-F18-06). Set inside the message insert when null and the message isn't a note.
- No new table, no change to existing columns; nullable columns added without a table rewrite.

### 2.2 Chat people rows
Meeting conversations get rows in `conversation_members`: `state` `accepted` (chat person) or `removed` (lost the chat; `pending`, `declined`, `left` aren't used for meetings). `external` = not a workspace member, worked out **at the time** (admission and every seat build re-check it, as `asTheyAreNow` does). `history_from` null (they read the whole chat).

Meeting conversations are made on first need today (`meeting-conversation.repository.ts`). From F18 every path below calls `meetingConversation(tx, …)` first, so the conversation exists.

| Event | Where (repository call) | Row |
|---|---|---|
| Meeting created (F02 Meet now / link, F13 schedule) | meetings and scheduling create transactions | organizer `accepted` |
| Invited members added (F13 create, Send update; invitees are series-wide, `series_only`) | `scheduling` create and `addInvitees` | `accepted` (from `removed`: back to `accepted`, `removed_from_call_at` cleared). Only a newly added invitee counts as a fresh invite: an update that keeps someone invited changes nothing, so after a call removal the organizer takes them off the invitees and adds them again |
| Invited members removed | `scheduling` `removeInvitees` | `removed` unless `in_call_at` is set or they're still organizer / co-organizer |
| Co-organizer named / un-named | F02 co-organizer repository | `accepted` / `removed` (same rule as invitees) |
| Signed-in person let into a call: direct join, lobby admission, rejoin | `attendances.repository` `insertAttendance`, `admitWaiting` and `moveAttendance` when the status becomes `admitted` (all run inside `calls.locked`); a transfer moves an existing seat, so the person already has their row | `accepted` with `in_call_at` set if empty, inside `calls.locked(meetingId)`; skipped when `removed_from_call_at` is set or the meeting already has 1,000 rows with `in_call_at` (AC-F18-17) |
| Removed from a call by an organizer | `controls.service` remove | `removed`, `removed_from_call_at` set. (`call-removal.service takeOut`, used for chat and workspace leaving, doesn't set it.) |
| Leaves or is removed from the workspace | new meeting branch next to F14's `inWorkspace` | the meeting rows of that workspace become `removed` (no "left" note), list `removed` published; external rows in other workspaces untouched |

The 1,000 cap counts only people added through calls (D099): invites and co-organizers are at most 1 + 10 + 250, so a meeting has at most 1,261 chat people. The three row changes that aren't in one transaction today (F13 `update` runs `saveChange`, `addInvitees`, `removeInvitees` separately) each change their rows inside their own repository call; a failure part-way leaves rows matching the invitees that were saved.

### 2.3 Fill-in step for existing meetings
Not in the migration (the `db-migration` skill: backfills are separate and re-runnable). `fillMeetingChatPeople` (`meeting-people-fill.repository.ts`) runs at server start, right after F14's `fillConversations` and before serving. It looks only at meeting chats with no chat people yet, 500 at a time in id order, and inserts with `ON CONFLICT DO NOTHING`: first people an organizer removed from a call (`removed` with `removed_from_call_at`), then signed-in people who got into a call (`in_call_at` = first admission; members only if still in the workspace, others only if they were external then), then the organizer, co-organizers and invited members who are still workspace members. Re-running changes nothing. No feature switch is needed: nothing is online yet (D017), and new meetings get their rows from the paths in 2.2. Copying `user_id` onto existing meeting reactions belongs to 2.5 (T6).

### 2.4 Chat setting and stopped meetings
- The setting in force is **`meetings.chat_mode`** (one per meeting, so per series, AC-F18-04). `calls.chat_mode_at_end` stays as history only.
- **Stopped** (AC-F18-13): the meeting's schedule is cancelled (`meeting_schedules.cancelled_at`) or the organizer isn't a workspace member (`organizerIsMember`). Link expiry doesn't stop the chat. `setMode` refuses a stopped meeting (the `managed` check gains it).
- Files: a meeting chat's total becomes 2 GB (`CHAT_FILE_BYTES`) in and outside calls (AC-F18-17).

### 2.5 Reactions by account in calls (D099)
In a meeting call a chat row names a signed-in person by their join (F03, D066's `Who` is one or the other). Changing that everywhere would touch every F03 action, so F18 does the narrow part: a reaction made in a call by a signed-in person also stores their account (`chat_reactions.user_id`). On the Chat screen it then shows as theirs, they can remove it, and F14's one-per-person rule stops a second one. Guests stay join-only. Old meeting reactions get the account from their join in the fill-in step (one per person and emoji). Message edits and deletes already match by account (`sender_user_id`). Pins and votes stay join-named (polls are call-only; pins are organizer tools).

## 3. Rules (who may do what)
`chat.permissions.ts` keeps F03's during-call table and replaces `canAfterMeeting` with **`canOutsideCall(action, facts)`**. Facts: `chatPerson` (accepted row), `organizer` (organizer, or co-organizer who is still a workspace member), `mode`, `stopped`, `external`, `outsideOff`, `callRunning`, `inCall`.

| Action | Allowed when |
|---|---|
| read, download | chatPerson and (mode ≠ in_meeting, or inCall, or (not callRunning and organizer)) |
| send, react, attach, editOwn, deleteOwn, typing | read allowed, mode = on, not stopped, not (external and outsideOff) |
| deleteAny | read allowed, organizer, not stopped (also with Off: moderation, D099) |
| pin | read allowed, organizer, mode = on, not stopped |
| setMode | chatPerson, organizer, not stopped |
| markRead, mute, pin chat, hide | read allowed |
| anything else (chat calls, polls, votes, members list, add/remove people, rename, leave, requests) | never: 404 for meeting chats |

People in a running call keep F03's during-call table through their ticket. Own edits and deletes no longer check the message's call (AC-F03-10 replaced). The send rights are checked again inside the message insert transaction for messages written from outside a call: `meetings.chat_mode` and `meeting_schedules.cancelled_at` are read `FOR SHARE`, so a setting change or a cancel waits for the save and can't slip between check and insert (`403 CHAT_OFF` / `CHAT_MEETING_CANCELLED`). An organizer leaving the workspace isn't locked this way; it is caught by the next request.

## 4. Backend endpoints / messages

### 4.1 A meeting seat, used by named routes only
`seatIn` (F14) keeps refusing meeting chats. A new `chats/chats-meeting-seat.ts` builds the seat for `kind = meeting` from `chats-meeting.repository.ts` (chat-people row, meeting setting, cancelled or organizer gone, running call and whether the person is in it, workspace membership now) and `outsideCallRefusal`. `who = { userId, attendanceId: null }`, `ownAnyTime: true`, `manager` = organizer, `maxChatFileBytes` 2 GB, no reading window. `deliver` = publish on the conversation's live-line channel and, **whenever a call is running**, `broadcast` into the call (so a removal by an organizer reaches the panel too).

The F14 routes call `seatFor(deps, userId, conversationId, { chat, meeting })`, which picks this seat for meeting chats, but **only** these routes use it: messages page / one / news / send / edit / delete, reactions, files (upload, link), GIF settings, pins, poll view; read mark, typing and pin / mute / hide chat follow with the list and line (T7, T9). Delete tries "delete own" first and then, for organizers, "remove any" (so moderation works with chat Off). Every other F14 and F15 route keeps calling `seatIn` and answers 404 for a meeting chat (TC sweep). The F15 chat-call check stays on `seatIn`. `GET /conversations/:id/members` answers 404 for meeting chats (D099).

Errors: `404 NOT_FOUND` when not a chat person or not allowed to read; `403 CHAT_OFF`, `403 CHAT_IN_MEETING_ONLY`, `403 CHAT_MEETING_CANCELLED`, `403 CHAT_OUTSIDE_OFF` (contracts error list and `en.json`). `ReadOnlyReason` in the contracts gains `chat_off`, `in_meeting_only`, `cancelled`; the list item gains `moderate: boolean` (organizer).

### 4.2 Live line: follow only what may be read now
- `activeConversationIds` keeps direct and group chats as they are and, for meeting chats, returns only those the person may read right now (one SQL condition: setting not In-meeting only, or in the running call, or organizer / co-organizer with no call running).
- **No leak by design:** while the setting is In-meeting only, the call seat doesn't put its news on the conversation channel at all (only into the call), so nobody outside the call can hear it, whatever their line follows. Messages from outside a call can't be written then.
- **Typing** in a meeting chat follows the right to write (`mayTypeIn`, the meeting seat with `typing`).
- **Refresh at once:** a call removal publishes a `refresh` control to the removed person (`CallsDeps.chatLost`); leaving the workspace publishes list `removed`; un-invites reach the person as `calendar` news, which now also makes their lines re-read. Call start / end and setting changes are picked up by the list news of T9 and, at the latest, by the safety net.
- **Safety net:** every line re-reads what it follows every 60 seconds (`REFRESH_MS`), so a lost Redis message can't keep someone following (S1).
- During a call with chat On or Off, F03's in-call news is **also** published on the conversation channel (`ChatDeps.liveNews`), so chat people outside the call see it.
- **Duplicates:** the same news can reach a window by the call and by the line. The web chat state keeps the last applied `seq` per message and ignores older or equal ones (T12).

### 4.3 Chat list
- `listRows` gains a meeting branch: accepted meeting rows of the workspace (or, in the Personal workspace, external rows), joined to the meeting for the title, shown only when (`first_message_at` set or `in_call_at` set) and `read` is allowed now. At most the 200 meeting chats with the latest activity are listed (as F14 capped it). `readableMeetings`/`meetingConversations` leave the list path.
- Read-only reason for meeting chats comes from the meeting rules (`chat_off`, `in_meeting_only`, `cancelled`, `outside_off` for the external viewer only), not from F14's `readOnlyReason` (which would lock the whole chat when anyone external is in it).
- **List news:** the first message (when `first_message_at` is set) publishes `added` to chat people who didn't have it listed; a person invited later to a chat that has messages gets `added`; losing the chat publishes `removed`; stopping publishes `changed`.
- **Read marks and "Seen":** `markRead` and `tellRead` treat meeting chats like groups (the `readableMeetings` fallback and the early return for meetings go). "Seen" shows while the meeting has ≤ 20 accepted rows (AC-F18-09).

### 4.4 Calendar, recent meetings, AI
- `GET /meetings/:id/schedule` (F13) gains `chatId: uuid | null`: the conversation id when the caller may `read` it now. The web `DetailsPane` uses it (replacing F13 T-fix-6's chat-list lookup).
- `GET /api/v1/me/meeting-chats` (F03 recent meetings) is built from rows with `in_call_at` and adds `conversationId` to `recentMeetingChatsSchema`.
- `chatForAi` and F03's after-meeting routes (`/meetings/:id/chat…`) keep F03's stricter rule (people who were in the meeting, read-only). Nothing leaks through them; the app stops using the after-meeting routes (T13), F07 moves the AI reader to the `read` rule, and F10 removes the routes (D099).

### 4.5 Chat setting outside a call (AC-F18-05)
`chat-upkeep.service modeChanged` stops returning early without a call: it always saves the note ("<name> turned chat off", …), publishes it on the conversation channel, sends it into the call when one runs, and publishes the line `refresh` (4.2).

### 4.6 Stopping and losing the chat live
- Cancelling a series or a single meeting (F13 cancel) publishes `changed` and `refresh` to every chat person within the cancel request.
- Organizer leaving the workspace: the `memberGone` hook publishes `changed` and `refresh` for the organizer's meetings at once (the minute job's orphan cancel stays for emails).
- A row becoming `removed` publishes list `removed` and `refresh` to that person.

## 5. Edge cases & errors
- **First message race:** two first messages both publish `added`; the app de-duplicates by conversation id.
- **Mode changes during a send:** the in-transaction check refuses with `403 CHAT_OFF`; the message shows "Not sent" with Retry (AC-F18-19).
- **Offline:** F14's queue, "Not sent", Retry with the client message id (never sent twice).
- **1,000 cap race:** counted inside `calls.locked(meetingId)`, so two joins can't both pass. The 1,001st gets F03's in-call chat only (no row; the repository returns who was refused).
- **Personal workspace:** only the owner is a member; others are external and get a row only once in a call (AC-F02-06).
- **Email invitee who joins the workspace later:** no row until they join a call or are invited by name (AC-F18-12).
- **A former member joining again by link:** admission re-checks membership, so the row becomes `external`.
- **Older windows** calling F03's after-meeting routes get answers from the new rules until F10 removes the routes.

## 6. Security & privacy
- Every route and live message decides through `canOutsideCall` or F03's table with fresh database reads (S1); rows carry `workspace_id` and every query filters by it (S2); a non-chat person gets 404 (the chat isn't revealed).
- Only named routes accept meeting chats; chat calls, polls outside calls and member lists are refused (4.1, sweep test).
- Lines follow a meeting chat only while it may be read, refreshed on every change and every 60 s (4.2), so In-meeting only and lost access don't leak.
- Email invitees and guests never get rows (AC-F18-12).
- Mentions only of accepted members (F14 `mentionable`); email addresses never shown.
- Rate limits: F14's per-person message, file and typing limits outside calls; F03's in calls. security.md S5 gains this line; the threat list gains "former invitee keeps reading" and "In-meeting only leaking to the line" (both tested).
- Data kept: member rows (state, `in_call_at`, `removed_from_call_at`, mute, pin, hide, read state). Deleted with the meeting (conversation cascade, AC-F03-43) and with the account (F14 account deletion deletes member rows). The data export gains the person's meeting chat rows (which meeting chats, muted/pinned/hidden, when first in a call); privacy-legal.md already names them.

## 7. Cost impact
None. One extra Redis publish per in-call message, refresh controls on call start/end, and member rows in Postgres.

## 8. Test approach
- **Unit:** `canOutsideCall` for every action × organizer × mode × stopped × external/outsideOff × call running × in call (AC-F18-01..05, 08, 13); the list filter (`first_message_at`, `in_call_at`, In-meeting only, 200 cap); web chat-state `seq` de-duplication.
- **Integration (API + Postgres + Redis):** migration 0014 and `fillMembers` on an F13 database (batches, re-run safe, removed and external cases); rows on create, invite, un-invite, co-organizer, every admission path, call removal (and `takeOut` not setting it), re-invite, workspace leave, the 1,000 cap under two parallel joins; the route sweep (only named routes accept meeting chats; chat call, poll, vote, members → 404) and each error code; the setting note within 2 s outside a call; first-message `added` (a setting note doesn't trigger it) and later-invite `added`; In-meeting only: an invitee's line hears nothing during the call and gets the chat back after joining; Off: read yes, write no, organizer Remove yes; stopped: cancel series vs one occurrence, organizer leaving (within 2 s); email invitee before and after joining a call, and after joining the workspace; external person keeps the chat after the workspace member leaves; outside chat off for external only; lobby admission in a later call after removal doesn't restore; in-call ↔ outside delivery; edits of in-call messages later; reactions "mine" across call and Chat screen; 2 GB file total; Calendar `chatId`; recent meetings `conversationId`; AI read rule; account deletion and export; 60 s line refresh.
- **Web unit/component:** meeting chat pane (message box, notes for Off / In-meeting only / cancelled / outside off, empty hint, no polls, header menu, organizer Remove); offline "Not sent" and Retry; Calendar Chat from `chatId`; Meetings → Open chat; notifications: message card, muted, Do not disturb, @mention; "Seen" at 20 and not at 21.
- **Desktop (Playwright, at verification):** invite → write before → join the call and see it → write from the Chat screen during the call → keep writing after; series between occurrences; cancel shows the note; keyboard and axe on the meeting chat and details (AC-F18-20).
- **Load:** F03/F14 load test extended to 1 organizer + 250 invited + 100 attendees (AC-F18-18).

## 9. Decisions made here
- **D099 (proposed):** meeting chats get member rows (amends D065's "meeting chats keep F03's rules"); signed-in people are named by account in calls too (amends D066); only named routes serve meeting chats; F03's after-meeting routes retire in F10; the 1,000 cap counts call joiners only; organizers may remove messages with chat Off; the server refuses member lists for meeting chats.
