---
feature: F18
title: Meeting chat before and after
status: in-progress
updated: 2026-12-08
---

# F18 Meeting chat before and after: Tasks (STEPS)

Small steps, done in order. Each step should be finishable and testable in one sitting.
Tick `[x]` when done and verified. Per D052/D092, each task runs only its own tests plus typecheck and lint;
component pictures, desktop tests and the load test run at `/spec-verify`.

- [x] **T1: Database.** Migration 0014 via `db-migration`: `conversation_members.in_call_at`, `removed_from_call_at`, `conversations.first_message_at` (nullable, no rewrite); `first_message_at` set on the first non-note message. Covers: AC-F18-06. Tests: TC-F18-08 (migration part), TC-F18-20 (note doesn't set it).
- [x] **T2: Rules table.** `canOutsideCall` / `outsideCallRefusal` in `chat.permissions.ts` (`canAfterMeeting` goes when F03's after-meeting routes switch to it, T11); contracts: error codes `CHAT_IN_MEETING_ONLY`, `CHAT_MEETING_CANCELLED` (with `CHAT_OFF`, `CHAT_OUTSIDE_OFF`). `ReadOnlyReason` (`chat_off`, `in_meeting_only`, `cancelled`) and the list item's `moderate` come with the list in T9, their texts in T12. Covers: AC-F18-01, 02, 03, 05, 08, 13. Tests: TC-F18-01, 02, 03, 04, 05.
- [x] **T3: Chat people rows.** Rows on meeting create (F02, F13), invites added/removed (F13), co-organizer named/un-named, every admission path (join, lobby, rejoin, transfer) inside `calls.locked` with the 1,000 cap, call removal (`removed_from_call_at`; not from `takeOut`), workspace leave (meeting branch), re-invite; `external` worked out at the time. Covers: AC-F18-11, 12, 14, 15, 16, 17. Tests: TC-F18-09, 10, 37, 38, 39, 40, 41, 42, 62 (the rows; the 404 and list parts of TC-37 to 41 are added with T5 and T9).
- [x] **T4: Fill-in step.** `fillMeetingChatPeople` at server start after `fillConversations` (batches of 500, re-runnable, removed and external cases); no feature switch (design 2.3); copying account ids onto old reactions moved to T6. Covers: AC-F18-06, 14, 15, 16. Tests: TC-F18-08 (fill-in part).
- [x] **T5: Meeting seat and named routes.** `meeting-member-seat.ts`, `seatFor` dispatcher on the named F14 routes only; every other F14/F15 route keeps 404 for meeting chats (members list too); send rights re-checked in the insert transaction; deliver to the conversation channel and into a running call; own edits/deletes any time; 2 GB files. Covers: AC-F18-01, 02, 04, 08, 09, 13, 17, 19. Tests: TC-F18-11, 12, 13, 16, 24, 32, 43, 44, 58, 59, 60, 65, 66, and the 404 parts of TC-37 to 41 (the list parts of TC-13, 24 and 60, and the read mark, typing and mute parts of TC-58, 60, 65 come with T7 and T9).
- [x] **T6: In calls.** Reactions in calls also name the signed-in person's account (design 2.5), old meeting reactions get it in the fill-in; in-call news also published on the conversation channel; 2 GB files in calls too (F03's TC-F03-60 now checks 2 GB). The call panel marking messages read moved to T12 (web). Covers: AC-F18-09, 10. Tests: TC-F18-29, 30, 31.
- [ ] **T7: Live line.** `activeConversationIds` follows a meeting chat only while readable; typing checks the send rule; `refresh` on call start/end, admission, setting change, stop and row change; 60 s safety refresh. Covers: AC-F18-03, 10, 13 to 16. Tests: TC-F18-14, 15, 61.
- [ ] **T8: Chat setting outside a call.** `modeChanged` always saves and publishes the note; series-wide; `setMode` refuses a stopped meeting; only organizers. Covers: AC-F18-04, 05. Tests: TC-F18-17, 18.
- [ ] **T9: Chat list, read marks and "Seen".** `ReadOnlyReason` gains `chat_off`, `in_meeting_only`, `cancelled`; list item `moderate`; meeting branch in `listRows` (title, filter, 200 cap, meeting read-only reasons), first-message and later-invite `added`, `removed`, `changed`; `markRead`/`tellRead` for meeting chats; "Seen" ≤ 20. Covers: AC-F18-03, 06, 08, 09. Tests: TC-F18-06, 19, 21, 22, 23, 25, 26, 27, 28, and the list parts of TC-37 to 41.
- [ ] **T10: Stopping.** Cancel (series or single) and organizer leaving publish `changed` and `refresh` at once; one-occurrence cancel changes nothing. Covers: AC-F18-13. Tests: TC-F18-34, 35, 36.
- [ ] **T11: Calendar, recent meetings, AI, export.** `chatId` in schedule details; `conversationId` in `/me/meeting-chats`; `chatForAi` read rule; data export gains meeting chat rows; email invitee checks. Covers: AC-F18-01, 12, 14. Tests: TC-F18-33, 45, 63, 64.
- [ ] **T12: Web meeting chat.** `ConversationPane` meeting chats on the chat path (remove `MeetingConversation`/`usePastChat`), hint and notes, header menu, organizer Remove, no polls outside a call, offline; chat-state keeps the last `seq` per message; texts in `en.json`. Covers: AC-F18-01, 02, 03, 07, 09, 10, 13, 19, 20. Tests: TC-F18-07, 46, 47, 50, 51, 52, and the "panel marks read" part of TC-F18-29.
- [ ] **T13: Web Calendar and Meetings.** `DetailsPane` Chat from `chatId` (replaces F13 T-fix-6's lookup); Meetings → Open chat on the Chat screen (remove `PastChat`). Covers: AC-F18-01, 03. Tests: TC-F18-48, 49.
- [ ] **T14: Docs.** F03/F14/F13 design notes, overview, security (S5, threats), privacy-legal check, READMEs, runbook, glossary ("chat people"), project structure. Covers: all (documentation is part of done).
- [ ] **T15: Desktop and load tests.** `tests/e2e/desktop/meeting-chat.spec.ts` and the load scenario in `tools/load.ts`; they run at verification. Covers: AC-F18-04, 13, 18, 20. Tests: TC-F18-53, 54, 55, 56, 57.
