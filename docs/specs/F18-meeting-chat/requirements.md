---
feature: F18
title: Meeting chat before and after
status: approved
updated: 2026-12-08
---

# F18 Meeting chat before and after: Requirements (WHAT)

## Goal
As in Microsoft Teams, a meeting's chat is a lasting conversation, not only something inside the call. People invited to a scheduled meeting can chat in it **before** it starts (to share an agenda or a file), the same chat shows **during** each call (F03), and people can keep writing **after** it ends. A repeating meeting has one chat for the whole series. This is the follow-up to F13 agreed in D096; the owner's choices and the points decided for the owner are in D098.

## Who uses it
- **Organizer and co-organizers** of a meeting.
- **Invited members:** workspace members invited to a scheduled meeting (F13), whatever their answer (Accepted, Maybe, Declined, No answer).
- **People who were in a call** of the meeting: workspace members and external people (signed in, from outside the workspace), also for Meet now and link meetings (F02).
- Unchanged: **guests** (no account) have the chat only while they are in a call (F03). **People invited by email who aren't workspace members** get no chat until they join a call; after that they count as people who were in it.

## Terms
- **Meeting chat:** the chat that belongs to a meeting (F03), shown in the call's Chat panel and, for chat people, in the Chat list (F14).
- **Chat people:** the organizer, the co-organizers, the invited members, and the workspace members and external people who got into any call of the meeting, minus anyone who lost the chat (AC-F18-13 to 16). At most 1,000 of them by joining calls (AC-F18-17).
- **Outside a call:** any time no call of the meeting is running: before the first call, between calls (a series, or a link meeting joined again, AC-F02-38) and after the last one.
- **Chat setting:** the meeting option **On**, **In-meeting only** or **Off** (F03), one for the whole meeting (a series included).
- **May write:** can send messages, files, GIFs and stickers, react and reply, mention, and edit or delete their own messages at any time (this replaces AC-F03-10's "during the meeting" for meeting chats). Pinning stays with the organizer and co-organizers (AC-F03-19); polls are created only during a call (AC-F03-21).

## User stories
- As an invited member, I want to write in the meeting's chat before it starts, so that I can share the agenda or ask a question beforehand.
- As someone who was in a meeting, I want to keep chatting in it afterwards, so that follow-ups stay with the meeting.
- As an organizer of a weekly meeting, I want one chat for the whole series, so that the history is in one place.
- As an organizer, I want **In-meeting only** and **Off** to keep their meaning, so that I can limit the chat when I need to.

## Acceptance criteria

### Outside a call
- **AC-F18-01:** WHEN the chat setting is **On** and no call is running, THEN every chat person may open the chat and write in it: from the Chat list, from the Meetings screen's recent meetings (F03), and for scheduled meetings from the Calendar's details panel (**Chat**, AC-F13-04). A declined answer doesn't take this away, as in Teams. This replaces AC-F03-42's "read-only" for **On**, for every kind of meeting.
- **AC-F18-02:** WHEN the chat setting is **Off**, THEN every chat person can open and read the chat (files included) and nobody can send, react, edit or delete, except that the organizer and co-organizers can still remove a message (as during a call, D099); it says "Chat is turned off for this meeting" (AC-F03-35).
- **AC-F18-03:** WHEN the chat setting is **In-meeting only**, THEN during a call only the people in that call read and write (F03); outside a call only the organizer and co-organizers can open it, read-only. For everyone else the Calendar's Chat button is hidden and the chat leaves their Chat list within 2 seconds of the call ending (or of the setting changing), and comes back when they join a call.
- **AC-F18-04:** WHEN a meeting repeats, THEN all its occurrences share one chat and one chat setting, and the setting in force at the moment always applies (this replaces AC-F03-36's "setting at the end" rule).
- **AC-F18-05:** WHEN the organizer or a co-organizer changes the chat setting outside a call (Meeting options in the meeting's details, F13; or after a call, F03), THEN it applies to the whole meeting (a series at once; it can't be changed for one occurrence), and people with the chat open see the change within 2 seconds with F03's note ("<name> turned chat off", "<name> turned chat on", "<name> limited chat to the meeting"). The server refuses the change from anyone else (AC-F03-38).

### In the Chat list
- **AC-F18-06:** WHEN a scheduled meeting's chat has no messages yet, THEN it isn't in the Chat lists of the organizer, co-organizers and invited members; WHEN the first message is sent, THEN within 5 seconds it shows in each of their lists under the meeting's title with the calendar picture (F14 AC-F14-28), unread for everyone but the sender. A chat-setting note doesn't count as a first message. People who were in a call keep getting the chat in their list as F14 AC-F14-28 says, also with no messages.
- **AC-F18-07:** WHEN a chat person opens a meeting chat with no messages, THEN it shows an empty chat with the hint "Messages here are seen by everyone invited and everyone who joins the meeting." and the message box ready (for those who may write).
- **AC-F18-08:** WHEN an external person was in a meeting, THEN its chat shows in their Personal workspace's Chat list (as F14 lists outside chats) and in their recent meetings. WHEN the workspace's owner or an admin turns off **Chat with people outside the workspace** (AC-F14-27), THEN external people can read but not write in its meeting chats outside a call.
- **AC-F18-09:** WHEN someone writes in a meeting chat outside a call, THEN everyone who has the chat open sees the message within 1 second (95th percentile, as AC-F03-01); the other chat people get it as unread, with F04's message notification (AC-F04-31) unless they muted the chat (AC-F14-05) or are in Do not disturb (AC-F04-22); an @mention notifies as AC-F04-33. Typing ("is typing…", AC-F14-23), Hide (AC-F14-35), pin and mute work as in a group chat; "Seen" shows only while the meeting has 20 chat people or fewer (AC-F14-24). Names show with "(External)" or "(Guest)" as in F03, never an email address.

### During a call
- **AC-F18-10:** WHEN a call of the meeting starts, THEN its Chat panel (F03) is the same chat with everything written before it; messages written outside the call (from the Chat screen, by chat people not in the call) reach the call's Chat panel within 1 second (95th percentile) and the other way round, while the setting is **On**. With **Off** nobody writes (AC-F03-35); with **In-meeting only** only the people in the call do (AC-F18-03).
- **AC-F18-11:** WHEN someone joins a call who wasn't invited (for example by link), THEN they get the chat as in F03 (AC-F03-02), including messages written before, and from then on they are chat people.
- **AC-F18-12:** WHEN a person is invited by email but isn't a workspace member, THEN they can't open the chat before they join a call; WHEN they join, THEN AC-F18-11 applies. Becoming a workspace member later doesn't make them an invited member; the organizer can invite them again by name.

### Cancelling and ending
- **AC-F18-13:** WHEN the organizer cancels a whole series or a single (not repeating) meeting, or the meeting stops working because its organizer left or was removed from the workspace (AC-F02-07, AC-F13-29), THEN within 2 seconds its chat becomes read-only for everyone who could read it just before (organizer and co-organizers included; nobody can send, react, edit or delete), with the note "This meeting was cancelled." in place of the message box; it stays in their Chat lists. If a call is running, the call ends first as F13 says and the chat then follows this rule. Cancelling one occurrence of a series changes nothing in the chat.

### Losing the chat
- **AC-F18-14:** WHEN a person stops being an invited member (invitees are for the whole meeting, F13), or stops being a co-organizer, and was never in a call of the meeting, THEN within 2 seconds they can no longer open, read or write in its chat, and it leaves their Chat list. A person invited later is a chat person with the whole history.
- **AC-F18-15:** WHEN a person is removed from a call (AC-F03-40), THEN within 2 seconds they lose the meeting chat, also if they are invited, until the organizer or a co-organizer invites them again (Send update, AC-F13-18); being let in from the lobby in a later call doesn't give it back.
- **AC-F18-16:** WHEN a person leaves or is removed from the workspace, THEN within 2 seconds they lose its meeting chats (F14 AC-F14-34, F13 AC-F13-29); an external person keeps the chats of meetings they were in, as AC-F18-08 says.

### Limits and quality
- **AC-F18-17:** WHEN 1,000 people have already become chat people by joining calls of a meeting, THEN further people who join a call get the chat only during that call (F03), not outside calls. Invited members and co-organizers don't count toward the 1,000 (at most 1 + 10 + 250, D099). A meeting chat's files may total 2 GB, as a chat (F14), instead of F03's 500 MB (AC-F03-34).
- **AC-F18-18:** WHEN a meeting chat has its organizer, 250 invited members and 100 more people who were in a call, THEN a message reaches everyone with the chat open within 1 second (95th percentile, on the reference computer with simulated participants; the F03 and F14 load tests extended).
- **AC-F18-19:** WHEN there's no connection, THEN the meeting chat shows what it last loaded with an offline notice, and messages show "Not sent" with **Retry** and are never sent twice (AC-F03-05, AC-F14-25).
- **AC-F18-20:** WHEN a screen reader or only the keyboard is used, THEN the empty-chat hint, the "turned off", "limited to the meeting" and "cancelled" notes, the meeting chat's Chat-list entry and the Calendar's Chat button are announced and reachable, as in F03 AC-F03-45; every new text is translated (AC-F03-46).

## Security & privacy
- Every rule is checked on the server for every request and live message, never only in the app (security.md S1, S2): the person must be one of the meeting's chat people in its workspace, with the chat setting and the meeting's state allowing the action. A wrong meeting or chat id answers "not found" (no hint that it exists).
- Losing the chat (AC-F18-13 to 16) takes effect on the live line within 2 seconds, as F03 AC-F03-40 and F14 AC-F14-34.
- People invited by email who aren't members never see workspace chat content before they join a call (AC-F18-12). Guests keep F03's rules.
- Access to the chat doesn't give access to the meeting's record, transcript or minutes (F02 "After the meeting", F06). Ask AI (F07) may use the chat only for people who can open it (S14).
- Message limits, file checks, link safety and rate limits are F03's and F14's, unchanged.
- New data kept: which chat people each meeting chat has (so invited members who never attend get unread counts, mute, pin and hide). It is kept as long as the chat, removed with it (AC-F03-43), and covered by account deletion and data export as AC-F03-44. The F13 privacy sweep of invitee rows 30 days after the last occurrence doesn't take the chat away (privacy-legal.md is updated).
- The link expiring (AC-F02-04, D093) doesn't close the chat, and chat messages don't keep the link alive. The chat is deleted only with the meeting record (AC-F03-43).

## Changes to other specs
These earlier specs gain a note pointing to F18 (rule 2 of CLAUDE.md), done with this requirements change:
- **F03:** "After the meeting" read-only (story and AC-F03-42), AC-F03-10's "during the meeting" for edits and deletes, AC-F03-36's "setting at the end", AC-F03-34's 500 MB.
- **F14:** AC-F14-03 and AC-F14-28 ("meetings they took part in", "afterwards the read-only chat"), AC-F14-21 ("meeting chats keep F03's rule").
- **F13:** AC-F13-04 ("for people who have joined; chat before the meeting is a follow-up").
- **privacy-legal.md:** the meeting chat row and the F13 invitee sweep.

## Out of scope
- Polls outside a call: polls stay a during-the-call tool (F03).
- Chat for guests, or for people invited by email before they join a call.
- Leaving a meeting chat (Hide is enough for now), turning it into a group chat, adding people from the Chat screen, or renaming it (the title comes from the meeting).
- Whether F06's minutes include messages written outside calls: decided in F06.
- Mobile and web apps (F10, F11): they get the same rules when built.

## Open questions
None. The owner chose (2026-12-08): keep writing after the meeting as in Teams; the chat shows in the Chat list after its first message; people invited by email who aren't members chat only once they join. The reviewer's further questions were decided for the owner, who was away and asked Claude to decide (D098): In-meeting only hides the chat outside calls; removal from a call takes the chat away until invited again; a Personal workspace meeting gives the chat before it only to its owner (everyone else is external, AC-F02-06); email invitees who later join the workspace aren't upgraded; external people read but don't write when outside chat is off; no "leave" for meeting chats, Hide only; at most 1,000 chat people from calls and 2 GB of files; organizers may remove messages with chat Off; no member list for meeting chats (D099).
