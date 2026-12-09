---
feature: F18
title: Meeting chat before and after
status: approved
updated: 2026-12-08
---

# F18 Meeting chat before and after: Test Cases

Written **before** the code. Each test case becomes an automated test.
Levels: unit, component (React, Vitest), integration (real Postgres and Redis), desktop (real Electron windows, Playwright), security, performance.

Test names must include the TC and AC IDs, e.g. `TC-F18-14 [AC-F18-03] In-meeting only: outside a call only organizers open the chat, read-only`.

**Set-up:**
- Unit and component tests use a fake clock and fake API data. Integration tests use the test backend (`test-support/`) with real Postgres and Redis; "within 2 s" and "within 5 s" cases listen on the real live line and fail on a late message.
- Each case sits at the cheapest level that proves it. Rules go in the unit table, the API and database behaviour in integration, screens in component tests. Per D092, desktop cases stay few and go in ONE file, `tests/e2e/desktop/meeting-chat.spec.ts`.
- Security cases follow `docs/architecture/security.md`: S1 (server checks every request and live message, TC-F18-05, 15, 58, 59, 61, 66), S2 (workspace scoping, TC-F18-60), S5 (limits, TC-F18-65), plus the privacy cases (TC-F18-62 to 64).
- The F02, F03, F04, F13, F14 and F15 suites must keep passing. F03's tests that said "after the meeting is read-only" are changed with this feature, as the requirements' "Changes to other specs" says; their new versions are the cases below.
- Fixtures: "organizer", "co-organizer", "invitee" (workspace member), "attendee" (was in a call), "external" (signed-in, other workspace), "email invitee" (not a member), "guest" (no account).

## Test cases

### Unit

### TC-F18-01: Read and download outside a call
- **Covers:** AC-F18-01, AC-F18-02, AC-F18-03
- **Level:** unit
- **File:** `apps/api/src/modules/chat/chat.outside-call.permissions.test.ts`
- **Given** `canOutsideCall` and every combination of chat person or not, organizer or not, mode (On, In-meeting only, Off), call running or not, in the call or not, stopped or not
- **When** `read` and `download` are asked
- **Then** non-chat people never read; On and Off allow every chat person; In-meeting only allows only people in the running call, or the organizer when no call runs

### TC-F18-02: Write actions outside a call
- **Covers:** AC-F18-01, AC-F18-02, AC-F18-03, AC-F18-13
- **Level:** unit
- **File:** `apps/api/src/modules/chat/chat.outside-call.permissions.test.ts`
- **Given** the same table
- **When** send, react, attach, editOwn, deleteOwn and typing are asked
- **Then** allowed only when read is allowed, mode is On and the meeting isn't stopped; Off, In-meeting only (organizer outside a call) and stopped all refuse with the matching reason (`chat_off`, `in_meeting_only`, `cancelled`)

### TC-F18-03: Remove, pin and change the setting
- **Covers:** AC-F18-02, AC-F18-05, AC-F18-13
- **Level:** unit
- **File:** `apps/api/src/modules/chat/chat.outside-call.permissions.test.ts`
- **Given** the table
- **When** deleteAny, pin and setMode are asked
- **Then** deleteAny is allowed for organizers who can read, also with Off, but not when stopped; pin needs organizer, On and not stopped; setMode needs a chat person who is organizer and not stopped; an ordinary chat person gets no, a co-organizer who left the workspace counts as no organizer

### TC-F18-04: External person and "Chat with people outside the workspace" off
- **Covers:** AC-F18-08
- **Level:** unit
- **File:** `apps/api/src/modules/chat/chat.outside-call.permissions.test.ts`
- **Given** an external chat person with outside chat on, then off
- **When** read and write actions are asked outside a call
- **Then** with it off they read and download but can't send, react, attach, edit or delete (reason `outside_off`); members are unaffected; markRead, mute, pin chat and hide still work

### TC-F18-05: Group-only actions are never allowed, security
- **Covers:** AC-F18-02, AC-F18-03
- **Level:** security
- **File:** `apps/api/src/modules/chat/chat.outside-call.permissions.test.ts`
- **Given** every actor, including the organizer
- **When** chat call, poll create, vote, members list, add or remove people, rename, leave and requests are asked
- **Then** every answer is "never"

### TC-F18-06: Chat list filter
- **Covers:** AC-F18-03, AC-F18-06, AC-F18-08
- **Level:** unit
- **File:** `apps/api/src/modules/chats/chats-meeting-list.test.ts`
- **Given** meeting rows with and without `first_message_at`, with and without `in_call_at`, In-meeting only with and without a running call, external rows in Personal and in other workspaces, and 250 meeting chats
- **When** the list filter runs
- **Then** a row shows only with `first_message_at` or `in_call_at` set and read allowed now; In-meeting only rows drop for non-organizers outside a call; external rows show only in the Personal workspace; only the 200 with the latest activity remain

### TC-F18-07: Web chat state ignores older news
- **Covers:** AC-F18-09, AC-F18-10
- **Level:** unit
- **File:** `apps/web/src/features/meetings/chat/chat-state.test.ts`
- **Given** the same message news arriving twice, once from the call and once from the live line, and in the wrong order
- **When** the state applies them
- **Then** the message shows once, the highest `seq` wins, and "mine" for a reaction matches the account when there is one, else the join

### Database

### TC-F18-08: Migration 0014 and the fill-in step
- **Covers:** AC-F18-06, AC-F18-14, AC-F18-15, AC-F18-16
- **Level:** integration
- **File:** `packages/db/src/meeting-chat.integration.test.ts` (migration) and `apps/api/src/modules/chat/fill.integration.test.ts` (fill-in)
- **Given** an F13-era database: single and series meetings, invitees, co-organizers, signed-in attendances, a person removed from a call, a former workspace member who attended, a guest, an email invitee, 1,200 meetings
- **When** migration 0014 runs and then `fillMembers` runs twice
- **Then** the columns exist nullable with no rewrite; rows are `accepted` for organizer, co-organizers, invitees and signed-in attendees (`in_call_at` = first join); removed-from-call people are `removed` with `removed_from_call_at`; former members who attended are `external`; guests and email invitees get no row; reactions get `user_id` from their join; batches of 500 are used; the second run changes nothing

### TC-F18-09: Rows on create, invite and co-organizer changes
- **Covers:** AC-F18-06, AC-F18-14
- **Level:** integration
- **File:** `apps/api/src/modules/chat/meeting-members.integration.test.ts`
- **Given** Meet now, a link meeting and a scheduled meeting
- **When** each is created, then invitees are added and removed (create, Send update), then a co-organizer is named and un-named
- **Then** the organizer gets an `accepted` row at creation; invitees and co-organizers get `accepted`; removal gives `removed` unless `in_call_at` is set or they are still organizer or co-organizer; adding again returns `accepted` with `removed_from_call_at` cleared; the conversation exists before every call

### TC-F18-10: Rows on every way into a call
- **Covers:** AC-F18-11, AC-F18-17
- **Level:** integration
- **File:** `apps/api/src/modules/chat/meeting-members.integration.test.ts`
- **Given** a signed-in member, an external person and a returning former member
- **When** each gets in by direct join, lobby admission, rejoin and transfer
- **Then** each gets an `accepted` row with `in_call_at` set once; external is worked out at that moment (the former member becomes `external`); a person with `removed_from_call_at` set gets no row change

### Behaviour outside a call (API)

### TC-F18-11: On: every chat person writes outside a call
- **Covers:** AC-F18-01
- **Level:** integration
- **File:** `apps/api/src/modules/chat/meeting-chat.integration.test.ts`
- **Given** a scheduled meeting, chat On, no call running, with an organizer, a co-organizer, an invitee and an attendee of an earlier call, in a Meet now meeting and a link meeting too
- **When** each opens the chat, sends a message, a file, a GIF and a sticker, reacts, replies, mentions, edits and deletes their own message
- **Then** every action works; the message is on the live line of the others; pinning works only for the organizer and co-organizer; creating a poll is refused

### TC-F18-12: A declined answer keeps the chat
- **Covers:** AC-F18-01
- **Level:** integration
- **File:** `apps/api/src/modules/chat/meeting-chat.integration.test.ts`
- **Given** invitees who answered Accepted, Maybe, Declined and No answer
- **When** each writes in the chat
- **Then** all four may

### TC-F18-13: Off: read yes, write no, organizer removes
- **Covers:** AC-F18-02
- **Level:** integration
- **File:** `apps/api/src/modules/chat/meeting-chat.integration.test.ts`
- **Given** chat Off, no call, an organizer, an invitee, and old messages with a file
- **When** the invitee reads, downloads the file, then tries send, react, edit, delete; the organizer removes a message
- **Then** reading and download work; every write answers `403 CHAT_OFF`; the organizer's removal works and others see it live; the list item says `readOnlyReason: chat_off`

### TC-F18-14: In-meeting only outside a call
- **Covers:** AC-F18-03
- **Level:** integration
- **File:** `apps/api/src/modules/chat/meeting-chat.integration.test.ts`
- **Given** In-meeting only, no call running, an organizer, an invitee and an attendee
- **When** each opens the chat and the list is read; then the call ends while the invitee has the chat open
- **Then** the organizer reads but can't write (`403 CHAT_IN_MEETING_ONLY`); invitee and attendee get 404; the chat leaves their list within 2 s of the call ending or of the setting changing, and returns when they join a call

### TC-F18-15: In-meeting only does not leak to the live line, security
- **Covers:** AC-F18-03, AC-F18-10
- **Level:** security
- **File:** `apps/api/src/modules/chat/meeting-chat-line.integration.test.ts`
- **Given** In-meeting only; an invitee with the Chat screen's live line open and not in the call; an attendee in the call
- **When** the call starts and messages are sent inside it; later the invitee joins the call; then the call ends
- **Then** the invitee's line gets no message and no news of the chat while outside (it also drops the chat when the call starts, before the first message); after joining it follows again; after the call ends it drops it within 2 s

### TC-F18-16: A series has one chat and one setting
- **Covers:** AC-F18-04
- **Level:** integration
- **File:** `apps/api/src/modules/chat/meeting-chat.integration.test.ts`
- **Given** a weekly series with several occurrences and calls
- **When** chat is opened from different occurrences, and the setting is changed between two calls
- **Then** it is one conversation id; `meetings.chat_mode` in force at that moment applies (not the setting at the end of an old call); the setting can't be changed per occurrence

### TC-F18-17: Setting change outside a call
- **Covers:** AC-F18-05
- **Level:** integration
- **File:** `apps/api/src/modules/chat/meeting-chat.integration.test.ts`
- **Given** no call running, an invitee with the chat open on the live line, a series
- **When** an organizer, then a co-organizer, changes the setting to Off, On and In-meeting only
- **Then** the whole series changes at once; within 2 s the invitee gets the note ("<name> turned chat off", "turned chat on", "limited chat to the meeting") and the new state; the note is saved in the chat history and doesn't count as a first message

### TC-F18-18: Only organizers may change the setting, security
- **Covers:** AC-F18-05
- **Level:** security
- **File:** `apps/api/src/modules/chat/meeting-chat.integration.test.ts`
- **Given** an invitee, an attendee, an external person and an email invitee
- **When** each tries to change the setting outside a call
- **Then** each is refused (404 when they can't read, 403 otherwise), and the setting is unchanged; a stopped meeting refuses the organizer too

### Chat list

### TC-F18-19: Hidden until the first message, then listed within 5 s
- **Covers:** AC-F18-06
- **Level:** integration
- **File:** `apps/api/src/modules/chats/chats-meeting.integration.test.ts`
- **Given** a scheduled meeting with an organizer, co-organizer and invitees, no messages
- **When** lists are read; then an invitee sends the first message
- **Then** at first the chat is in none of their lists; within 5 s it is in each list with the meeting's title and calendar picture, unread for everyone but the sender

### TC-F18-20: A setting note is not a first message
- **Covers:** AC-F18-06
- **Level:** integration
- **File:** `apps/api/src/modules/chats/chats-meeting.integration.test.ts`
- **Given** a meeting chat with no messages
- **When** the setting changes, a call starts and someone leaves (notes only)
- **Then** `first_message_at` stays empty, no `added` news is published, and invitees' lists still don't show it

### TC-F18-21: People who were in a call keep the chat with no messages
- **Covers:** AC-F18-06
- **Level:** integration
- **File:** `apps/api/src/modules/chats/chats-meeting.integration.test.ts`
- **Given** an attendee of a call with no messages written
- **When** the call ends and they read their list
- **Then** the chat is listed; invitees who weren't there still don't see it

### TC-F18-22: Invited later to a chat with messages
- **Covers:** AC-F18-06, AC-F18-14
- **Level:** integration
- **File:** `apps/api/src/modules/chats/chats-meeting.integration.test.ts`
- **Given** a meeting chat that has messages
- **When** a member is invited with Send update
- **Then** they get list `added` news, the chat is in their list, and they read the whole history

### TC-F18-23: External person sees the chat in Personal and in recent meetings
- **Covers:** AC-F18-08
- **Level:** integration
- **File:** `apps/api/src/modules/chats/chats-meeting.integration.test.ts`
- **Given** an external person who was in a meeting of another workspace
- **When** they read their Chat lists and recent meetings
- **Then** the chat is in their Personal workspace's list (and not in the host workspace's list) and in recent meetings with its `conversationId`

### TC-F18-24: Outside chat off: external reads, can't write
- **Covers:** AC-F18-08
- **Level:** integration
- **File:** `apps/api/src/modules/chats/chats-meeting.integration.test.ts`
- **Given** an external person and a member in the chat; the owner turns off "Chat with people outside the workspace"
- **When** both try to write outside a call
- **Then** the external gets `403 CHAT_OUTSIDE_OFF` and still reads; the member writes; the list note differs per viewer (`outside_off` only for the external); the chat isn't locked for others because someone external is in it; in a call the external's F03 rights apply

### TC-F18-25: Delivery speed and unread
- **Covers:** AC-F18-09
- **Level:** integration
- **File:** `apps/api/src/modules/chat/meeting-chat-line.integration.test.ts`
- **Given** 20 chat people, some with the chat open, some without
- **When** one sends 100 messages outside a call
- **Then** the 95th percentile to those with it open is under 1 s; the others have unread counts, the sender none

### TC-F18-26: Typing, Hide, pin and mute work as in a group chat
- **Covers:** AC-F18-09
- **Level:** integration
- **File:** `apps/api/src/modules/chats/chats-meeting.integration.test.ts`
- **Given** a meeting chat
- **When** people type, then hide, pin and mute it
- **Then** "is typing…" reaches others (refused when writing isn't allowed); Hide drops it from the list until the next message; pin and mute save per person; mute stops notices

### TC-F18-27: "Seen" at 20 and not at 21
- **Covers:** AC-F18-09
- **Level:** integration
- **File:** `apps/api/src/modules/chats/chats-meeting.integration.test.ts`
- **Given** a meeting chat with 20 accepted rows, then 21
- **When** people mark it read
- **Then** with 20 "Seen" is reported; with 21 it isn't; markRead works for meeting chats (no early return)

### TC-F18-28: Names show "(External)" or "(Guest)", never an email
- **Covers:** AC-F18-09
- **Level:** integration
- **File:** `apps/api/src/modules/chats/chats-meeting.integration.test.ts`
- **Given** messages by members, an external person and a guest
- **When** the chat page and list are read
- **Then** names carry "(External)" or "(Guest)" as in F03; no answer contains an email address

### During a call

### TC-F18-29: Call and outside are one chat, both ways
- **Covers:** AC-F18-10
- **Level:** integration
- **File:** `apps/api/src/modules/chat/meeting-chat-call.integration.test.ts`
- **Given** messages written before; a call starts; an invitee outside the call has the Chat screen open
- **When** the invitee writes from the Chat screen, and an in-call person writes in the panel
- **Then** the Chat panel shows the old messages; the outside message reaches the panel within 1 s (95th percentile) and the other way round; the Chat screen is not told twice (see TC-F18-07); the panel marks messages read

### TC-F18-30: Off and In-meeting only during a call
- **Covers:** AC-F18-10
- **Level:** integration
- **File:** `apps/api/src/modules/chat/meeting-chat-call.integration.test.ts`
- **Given** a running call with the setting Off, then In-meeting only
- **When** in-call people and outside chat people write
- **Then** with Off nobody writes; with In-meeting only the in-call people write and outside people can't read or write

### TC-F18-31: Reactions and "mine" by account
- **Covers:** AC-F18-10
- **Level:** integration
- **File:** `apps/api/src/modules/chat/meeting-chat-call.integration.test.ts`
- **Given** a signed-in person and a guest react in a call
- **When** the signed-in person later reads the chat from the Chat screen and edits a message written in the call
- **Then** the seat in the call carries `userId`; the reaction shows as theirs on the Chat screen; the guest's stays join-only; the edit works

### TC-F18-32: Joiner by link gets the chat with its history
- **Covers:** AC-F18-11
- **Level:** integration
- **File:** `apps/api/src/modules/chat/meeting-chat-call.integration.test.ts`
- **Given** a signed-in member and an external person who weren't invited, and messages written before
- **When** each joins by link
- **Then** each reads the whole history in the call; after the call they still have the chat; each is a chat person from then on

### TC-F18-33: Email invitee has no chat before joining, security
- **Covers:** AC-F18-12
- **Level:** security
- **File:** `apps/api/src/modules/chat/meeting-chat-call.integration.test.ts`
- **Given** a person invited by email who isn't a member
- **When** they try to read or write before joining a call; then they join; then they join the workspace as a member
- **Then** before: 404 and no row; after joining a call: chat person; becoming a member later changes nothing in the invitee list (no upgrade); inviting them by name makes an invited member

### Cancelling and ending

### TC-F18-34: Cancelling a series or a single meeting makes the chat read-only
- **Covers:** AC-F18-13
- **Level:** integration
- **File:** `apps/api/src/modules/chat/meeting-chat-stopped.integration.test.ts`
- **Given** a series, a single meeting, an organizer and invitees with the chat open, and a variant with a running call
- **When** the organizer cancels
- **Then** within 2 s everyone who could read it can still read but not write, react, edit or delete (also the organizer; `403 CHAT_MEETING_CANCELLED`); the list says `cancelled` and keeps it; with a call, the call ends first and the chat follows

### TC-F18-35: Cancelling one occurrence changes nothing
- **Covers:** AC-F18-13
- **Level:** integration
- **File:** `apps/api/src/modules/chat/meeting-chat-stopped.integration.test.ts`
- **Given** a weekly series
- **When** one occurrence is cancelled
- **Then** the chat still accepts writing and no live news is sent

### TC-F18-36: Organizer leaves or is removed from the workspace
- **Covers:** AC-F18-13
- **Level:** integration
- **File:** `apps/api/src/modules/chat/meeting-chat-stopped.integration.test.ts`
- **Given** an organizer's scheduled meetings with open chats; a link meeting with an expired link
- **When** the organizer leaves, or is removed from, the workspace
- **Then** within 2 s the chats become read-only for everyone; an expired link alone does not stop the chat

### Losing the chat

### TC-F18-37: Un-invited or un-named person loses the chat
- **Covers:** AC-F18-14
- **Level:** integration
- **File:** `apps/api/src/modules/chat/meeting-chat-access.integration.test.ts`
- **Given** an invitee who was never in a call, an invitee who was, and a co-organizer who was not
- **When** each is removed from the invitees or the co-organizers
- **Then** the first and third get 404 on open, read and write within 2 s, with list `removed`; the one who was in a call keeps the chat; being invited again brings the whole history

### TC-F18-38: Removed from a call loses the chat
- **Covers:** AC-F18-15
- **Level:** integration
- **File:** `apps/api/src/modules/chat/meeting-chat-access.integration.test.ts`
- **Given** an invited member and a signed-in attendee in a running call
- **When** an organizer removes each
- **Then** within 2 s both lose the chat (404, list `removed`), also the invited one; the panel is told too; the workspace-leaving `takeOut` path does not set `removed_from_call_at`

### TC-F18-39: Lobby admission doesn't restore it, a fresh invite does
- **Covers:** AC-F18-15
- **Level:** integration
- **File:** `apps/api/src/modules/chat/meeting-chat-access.integration.test.ts`
- **Given** a person removed from a call
- **When** they are admitted from the lobby in a later call, then an update keeps them invited, then the organizer takes them off the invitees and adds them again
- **Then** the chat is still gone after admission (they get only F03's rights in that call) and after the update that only keeps them; after being added again it is back with `removed_from_call_at` cleared

### TC-F18-40: Leaving the workspace
- **Covers:** AC-F18-16
- **Level:** integration
- **File:** `apps/api/src/modules/chat/meeting-chat-access.integration.test.ts`
- **Given** a member in invited and attended meeting chats of that workspace
- **When** they leave, or are removed from, the workspace
- **Then** within 2 s every meeting chat of that workspace is gone for them (404, list `removed`, no "left" note); rows in other workspaces are untouched

### TC-F18-41: An external person keeps their chats
- **Covers:** AC-F18-16
- **Level:** integration
- **File:** `apps/api/src/modules/chat/meeting-chat-access.integration.test.ts`
- **Given** an external person who was in a meeting, and a member who leaves the workspace
- **When** the member leaves
- **Then** the external person keeps reading the chat in their Personal list

### Limits and quality

### TC-F18-42: 1,000-people cap under parallel joins
- **Covers:** AC-F18-17
- **Level:** integration
- **File:** `apps/api/src/modules/chat/meeting-chat-limits.integration.test.ts`
- **Given** a meeting with 999 rows that have `in_call_at`, plus a full set of invited members and co-organizers
- **When** two people join at the same moment, then a third later
- **Then** exactly one more gets a row (1,000); the others get the chat only during the call and none outside; invited members and co-organizers are not counted

### TC-F18-43: 2 GB files for a meeting chat
- **Covers:** AC-F18-17
- **Level:** integration
- **File:** `apps/api/src/modules/chat/meeting-chat-limits.integration.test.ts`
- **Given** a meeting chat with files totalling just under 2 GB (the limit set low through the test setting), in and outside a call
- **When** one more file passes the total
- **Then** it's refused as a chat is (F14); one under the total is accepted; F03's 500 MB no longer applies

### TC-F18-44: Retry never sends twice
- **Covers:** AC-F18-19
- **Level:** integration
- **File:** `apps/api/src/modules/chat/meeting-chat.integration.test.ts`
- **Given** a meeting chat message sent with a client message id
- **When** the same send is repeated after a lost answer, and when the setting turns Off between the check and the insert
- **Then** the first gives one message only; the second is refused `403 CHAT_OFF` inside the insert transaction

### TC-F18-45: Calendar `chatId` and recent meetings
- **Covers:** AC-F18-01
- **Level:** integration
- **File:** `apps/api/src/modules/scheduling/scheduling-chat.integration.test.ts`
- **Given** scheduled meetings with each chat setting, one cancelled, one with an email invitee
- **When** `GET /meetings/:id/schedule` and `GET /me/meeting-chats` are read by different people
- **Then** `chatId` is set only when the caller may read now (null for In-meeting only outside a call for non-organizers, for non-chat people and email invitees); recent meetings carry `conversationId`

### Screens (component)

### TC-F18-46: Meeting chat pane: hint and notes
- **Covers:** AC-F18-02, AC-F18-07, AC-F18-20
- **Level:** component
- **File:** `apps/web/src/pages/ChatsPage/MeetingChat.test.tsx`
- **Given** an empty meeting chat, then chats that are Off, In-meeting only (organizer), cancelled, and one with outside chat off for an external viewer
- **When** each is rendered
- **Then** the empty chat shows "Messages here are seen by everyone invited and everyone who joins the meeting." with the message box ready for those who may write; otherwise a note replaces the box ("Chat is turned off for this meeting", "Chat is limited to the meeting", "This meeting was cancelled.", F14's outside-off note); setting notes read "<name> turned chat off" and so on

### TC-F18-47: Header menu, Remove and no polls
- **Covers:** AC-F18-02
- **Level:** component
- **File:** `apps/web/src/pages/ChatsPage/MeetingChat.test.tsx`
- **Given** a meeting chat as organizer and as invitee, with Off and with On
- **When** the header menu and a message's menu open
- **Then** the header has pin, mute, hide only (no members, Add people, rename, leave, call buttons); only the organizer sees Remove, also with Off; no poll button outside a call

### TC-F18-48: Calendar Chat button
- **Covers:** AC-F18-01, AC-F18-03
- **Level:** component
- **File:** `apps/web/src/pages/CalendarPage/CalendarPage.test.tsx`
- **Given** details with `chatId` set, with `chatId` null, and after a live `calendar` news changes it
- **When** the details panel renders
- **Then** **Chat** shows only with `chatId` and opens the Chat screen on that chat; it is hidden when null and follows the live change

### TC-F18-49: Meetings screen, Open chat
- **Covers:** AC-F18-01
- **Level:** component
- **File:** `apps/web/src/pages/MeetingsPage/MeetingsPage.test.tsx`
- **Given** recent meetings with `conversationId`
- **When** the person chooses **Open chat**
- **Then** the Chat screen opens on that chat; the old read-only view isn't used

### TC-F18-50: Notifications for outside-call messages
- **Covers:** AC-F18-09
- **Level:** component
- **File:** `apps/web/src/pages/ChatsPage/MeetingChat.test.tsx`
- **Given** messages arriving with the chat not open, muted, in Do not disturb, and with an @mention
- **When** the notice logic runs
- **Then** a message card shows normally (AC-F04-31); none when muted or in Do not disturb; an @mention notifies as AC-F04-33; the unread count rises

### TC-F18-51: Offline meeting chat
- **Covers:** AC-F18-19
- **Level:** component
- **File:** `apps/web/src/pages/ChatsPage/MeetingChat.test.tsx`
- **Given** a loaded meeting chat and no connection
- **When** the person sends a message and the connection returns
- **Then** the last loaded messages show with an offline notice; the message is "Not sent" with **Retry**; Retry sends it once with the same client id

### TC-F18-52: Accessibility and translations (component)
- **Covers:** AC-F18-20
- **Level:** component
- **File:** `apps/web/src/pages/ChatsPage/MeetingChat.test.tsx`
- **Given** the meeting chat, Chat-list entry and Calendar Chat button in every language
- **When** rendered with testing-library role queries
- **Then** the hint and the "turned off", "limited to the meeting" and "cancelled" notes are in live or labelled regions; the list entry and the button have accessible names; every new key exists in all languages and `en.json`

### Desktop (Playwright, at verification)

### TC-F18-53: Invite, write before, join, write during, keep writing after
- **Covers:** AC-F18-01, AC-F18-07, AC-F18-09, AC-F18-10
- **Level:** e2e
- **File:** `tests/e2e/desktop/meeting-chat.spec.ts`
- **Given** two signed-in windows; one organizer schedules a meeting and invites the other
- **When** the invitee opens the chat from the Calendar, sees the empty hint, the organizer writes first; the invitee sees it unread in the Chat list; both join the call, one writes from the Chat screen and one in the panel; the call ends and they write again
- **Then** each message appears on the other side in each place; everything stays in one chat

### TC-F18-54: Series between occurrences
- **Covers:** AC-F18-04
- **Level:** e2e
- **File:** `tests/e2e/desktop/meeting-chat.spec.ts`
- **Given** a weekly meeting with two occurrences and calls
- **When** people write between the occurrences and the organizer changes the setting
- **Then** it is one chat with the whole history and the new setting applies to the next call too

### TC-F18-55: Cancel shows the note
- **Covers:** AC-F18-13
- **Level:** e2e
- **File:** `tests/e2e/desktop/meeting-chat.spec.ts`
- **Given** an invitee with the meeting chat open
- **When** the organizer cancels the meeting
- **Then** the message box is replaced by "This meeting was cancelled." and the chat stays in the list

### TC-F18-56: Keyboard and screen reader
- **Covers:** AC-F18-20
- **Level:** e2e
- **File:** `tests/e2e/desktop/meeting-chat.spec.ts`
- **Given** the meeting chat and the details panel
- **When** used with only the keyboard, and scanned with axe
- **Then** the Chat button, the list entry, the hint and the notes are reachable and announced; no axe violations

### Performance

### TC-F18-57: 1 organizer, 250 invited, 100 attendees
- **Covers:** AC-F18-18
- **Level:** performance
- **File:** `tools/load.ts` (extended F03/F14 scenario)
- **Given** simulated people: one organizer, 250 invited members and 100 more who were in a call, all with the chat open
- **When** messages are sent outside a call and during one
- **Then** the 95th percentile to everyone is under 1 s on the reference computer

### Security

### TC-F18-58: Route sweep: only named routes accept meeting chats, security
- **Covers:** AC-F18-05
- **Level:** security
- **File:** `apps/api/src/modules/chat/meeting-chat-security.integration.test.ts`
- **Given** a meeting chat and its organizer
- **When** every F14 and F15 route is called on it: chat call, poll create, vote, members list, add or remove people, rename, leave, requests
- **Then** each answers 404; only messages (page, send, edit, delete), reactions, files, read mark, typing, pin message, pin, mute and hide chat work; the list of accepted routes equals the design's list, so a new route fails the test until named

### TC-F18-59: Outsider gets 404, not 403, security
- **Covers:** AC-F18-03, AC-F18-12
- **Level:** security
- **File:** `apps/api/src/modules/chat/meeting-chat-security.integration.test.ts`
- **Given** a workspace member who is not a chat person, a wrong id, a random uuid
- **When** they call each named route, plus setMode
- **Then** all answer the same 404 body; the error codes `CHAT_OFF`, `CHAT_IN_MEETING_ONLY`, `CHAT_MEETING_CANCELLED`, `CHAT_OUTSIDE_OFF` appear only for chat people

### TC-F18-60: Workspace separation, security
- **Covers:** AC-F18-08, AC-F18-16
- **Level:** security
- **File:** `apps/api/src/modules/chat/meeting-chat-security.integration.test.ts`
- **Given** meeting chats in workspace A and B, a person in both, and an external person of A
- **When** they read lists and call routes with ids of the other workspace
- **Then** nothing crosses: list, line and routes are filtered by `workspace_id`; the external person sees A's chat only in Personal

### TC-F18-61: Lost access stops the live line within 2 s, and the 60 s safety net, security
- **Covers:** AC-F18-14, AC-F18-15, AC-F18-16
- **Level:** security
- **File:** `apps/api/src/modules/chat/meeting-chat-line.integration.test.ts`
- **Given** an open line following a meeting chat; the refresh message is then dropped on purpose in one case
- **When** the person is un-invited, removed from a call, leaves the workspace; and in the lost-message case 60 s pass on a fake clock
- **Then** no message after 2 s reaches them in the first three; in the lost-message case the line drops the chat at the next 60 s refresh

### TC-F18-62: Email invitees and guests never get rows, security
- **Covers:** AC-F18-12
- **Level:** security
- **File:** `apps/api/src/modules/chat/meeting-members.integration.test.ts`
- **Given** guests and email invitees across create, Send update and joining
- **When** rows are read from the database and the routes are called
- **Then** no row exists for them; guests keep F03's in-call rights only; a guest cannot open the chat after the call

### TC-F18-63: Chat access gives no record, and Ask AI follows the read rule, security
- **Covers:** AC-F18-12
- **Level:** security
- **File:** `apps/api/src/modules/chat/meeting-chat-security.integration.test.ts`
- **Given** an invitee with chat access who wasn't in the call
- **When** they ask for the record, transcript and minutes, and Ask AI uses `chatForAi`
- **Then** the record routes refuse as before; Ask AI sees the chat only for people who `read` it now

### TC-F18-64: Data export, account deletion, invitee sweep and link expiry
- **Covers:** AC-F18-14
- **Level:** security
- **File:** `apps/api/src/modules/chat/meeting-chat-security.integration.test.ts`
- **Given** a person with meeting chat rows, a meeting whose link expired, and the F13 sweep 30 days after the last occurrence
- **When** they export their data and delete the account; the sweep runs; the link expires
- **Then** the export lists the person's meeting chats (muted, pinned, hidden, first in a call); deletion removes the rows; the sweep doesn't take the chat away; link expiry doesn't close the chat and messages don't keep the link alive; deleting the meeting record deletes the chat

### TC-F18-65: Rate limits outside a call, security
- **Covers:** AC-F18-09
- **Level:** security
- **File:** `apps/api/src/modules/chat/meeting-chat-security.integration.test.ts`
- **Given** one person outside a call
- **When** they exceed F14's message, file and typing limits
- **Then** they get F14's rate-limit answers; messages with scripts or unsafe links are escaped and checked as in F03/F14

### TC-F18-66: A setting change can't slip between check and send, security
- **Covers:** AC-F18-05, AC-F18-19
- **Level:** security
- **File:** `apps/api/src/modules/chat/meeting-chat-security.integration.test.ts`
- **Given** a send held open between its permission check and the insert
- **When** an organizer turns chat Off, then also cancels, during that gap
- **Then** the insert reads the setting and stopped state `FOR SHARE` and refuses (`403 CHAT_OFF` / `CHAT_MEETING_CANCELLED`); no message is saved

## Coverage

| Acceptance criterion | Test cases |
|---|---|
| AC-F18-01 | TC-F18-01, 02, 11, 12, 45, 48, 49, 53 |
| AC-F18-02 | TC-F18-01, 02, 03, 05, 13, 46, 47 |
| AC-F18-03 | TC-F18-01, 02, 05, 06, 14, 15, 48, 59 |
| AC-F18-04 | TC-F18-16, 54 |
| AC-F18-05 | TC-F18-03, 17, 18, 58, 66 |
| AC-F18-06 | TC-F18-06, 08, 09, 19, 20, 21, 22 |
| AC-F18-07 | TC-F18-46, 53 |
| AC-F18-08 | TC-F18-04, 06, 23, 24, 60 |
| AC-F18-09 | TC-F18-07, 25, 26, 27, 28, 50, 53, 65 |
| AC-F18-10 | TC-F18-07, 15, 29, 30, 31, 53 |
| AC-F18-11 | TC-F18-10, 32 |
| AC-F18-12 | TC-F18-33, 59, 62, 63 |
| AC-F18-13 | TC-F18-02, 03, 34, 35, 36, 55 |
| AC-F18-14 | TC-F18-08, 09, 22, 37, 61, 64 |
| AC-F18-15 | TC-F18-08, 38, 39, 61 |
| AC-F18-16 | TC-F18-08, 40, 41, 60, 61 |
| AC-F18-17 | TC-F18-10, 42, 43 |
| AC-F18-18 | TC-F18-57 |
| AC-F18-19 | TC-F18-44, 51, 66 |
| AC-F18-20 | TC-F18-46, 52, 56 |
