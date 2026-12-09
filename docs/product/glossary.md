# Glossary

Words used in MeetApp's documents and code, in plain English.

| Term | Meaning |
|---|---|
| **Workspace** | A company or team space. Members, meetings and data belong to it. Every user also has a personal workspace. |
| **Member / Owner / Admin** | Roles inside a workspace. The owner created it; admins manage it; members use it. |
| **Guest** | Someone who joins a meeting by link, or meeting ID and passcode, without an account. Shown as "(Guest)". |
| **External person** | Someone signed in to MeetApp who isn't in the meeting's workspace. Shown as "(External)". |
| **Meeting** | One call (scheduled or instant), with its participants, chat, transcript and minutes. |
| **Host** | Old word for the people running a meeting; since F02 see Organizer and Co-organizer. |
| **Organizer** | The person who created a meeting; has all its controls. |
| **Co-organizer** | A workspace member the organizer gave almost all the organizer's controls (up to 10 per meeting). |
| **Presenter** | Can share their screen and help run a meeting (let people in, mute, remove). By default everyone joins as a presenter. |
| **Attendee** | Can talk, show video, raise a hand and react, but not share or manage others. |
| **Lobby** | Where people wait until someone in the meeting lets them in (the "waiting room"). |
| **Meeting ID and passcode** | A 12-digit number and a 6-character code that lead to a meeting, as an alternative to its link. |
| **Participant** | Anyone in a meeting. |
| **Meet now** | Starting a meeting straight away, without planning it. |
| **Attendance** | One person's single visit to a call, from the lobby to leaving (`call_attendances`); a Rejoin makes a new one. |
| **Meeting ticket** | The secret the app gets when it asks to join; it proves which attendance is asking (sent as `X-Meeting-Ticket`, only its fingerprint is stored). |
| **Call pass** | The short-lived permission (10 minutes) the backend gives the app to connect to the call server for one call, with that person's rights. |
| **Meeting link** | A web address that leads to one meeting; anyone with it can ask to join (people outside the workspace wait in the lobby). |
| **Allow guests** | A workspace setting (owner and admins, in Workspace settings): when off, people without an account can't join the workspace's meetings. |
| **Pin** | Keeping one person large on your own screen; others don't see it. |
| **Load test** | A test that fills a meeting with simulated people to check speed and memory (`pnpm test:load`). |
| **Track** | One stream of audio or video from one participant (e.g. "Ali's microphone"). |
| **Transcript** | The written text of everything said in a meeting. |
| **Segment** | One line of the transcript: who spoke, when, and what they said. |
| **Caption** | A transcript line shown live during the meeting. |
| **Minutes** | The AI-written summary after a meeting: summary, decisions, action items, open questions. |
| **Action item** | A task from a meeting: who does what, by when. |
| **Ask AI** | Chatting with the AI about past meetings. |
| **Chunk** | A small piece of a transcript (~1 minute) stored for AI search. |
| **Embedding** | A "meaning fingerprint" of a chunk, so the AI can find text with similar meaning. |
| **Persona** | A user's description of themselves and their work, used to personalize AI. |
| **Integration / MCP** | A connection to another tool (Jira, Slack…) the AI can use, always with user confirmation. |
| **Spec** | The documents for a feature: requirements, design, tests, tasks, verification. |
| **AC (acceptance criterion)** | One checkable promise in a spec, e.g. `AC-F02-03`. |
| **TC (test case)** | One test that proves an AC, e.g. `TC-F02-07`. |
| **Token (design)** | A named design value (color, spacing) used instead of fixed values, so themes work. |
| **SFU / call server** | The server (LiveKit) that passes audio/video between participants. |
| **TURN** | A relay that keeps calls working when company firewalls block direct connections. |
| **Feature flag** | An on/off switch to enable a feature for some users before everyone. |

## Calls from chats (F15)
- **Chat call:** an audio or video call started from a one-to-one or group chat (not a meeting). Everyone in it is equal.
- **Ring / ringing:** the incoming call that shows on every open window of the person called, for up to 30 seconds.
- **In a call:** the status shown while a person is in a meeting or a chat call.
- **Seat:** one device's place in a call; a person may have up to 3 in one call.
- **Ring target:** where a ring is delivered: today every open app window; later phone notifications.

## Calls while MeetApp isn't in front (F16)
- **Ring window:** the small window above every app for an incoming call, while no MeetApp window is in front.
- **Mini call window:** the small window above every app during a call or meeting, with the speaker's live video and the main buttons.
- **Full call:** the call screen itself (F02, F15), with MeetApp's side menu beside it (F17).
- **Small call view:** the small panel at the bottom right of the MeetApp window that shows the call while the person is on another screen (F17): who is talking, the time, mute, camera, Leave; one click shows the full call.
- **Missed-call notification:** the Mac's own notification for a call nobody answered while MeetApp wasn't in front (needs a signed app, D080).

## Scheduling and calendar (F13)
- **Scheduled meeting:** a meeting with a date and time, and people invited to it; it has a normal meeting link, ID and passcode.
- **Series / occurrence:** a repeating meeting is a series; each date of it is an occurrence. Changes and answers apply to "This meeting" (one occurrence) or "The whole series".
- **Invitee:** someone invited: a member of the workspace, or anyone by email address (they get the invite as an email with a calendar file).
- **Answer:** an invitee's Accept, Maybe (tentative) or Decline; "No answer" until they choose.
- **Calendar file (.ics):** the standard file in invite emails that Outlook, Google Calendar and Apple Calendar understand.
- **Reminder:** the corner card 15 minutes before a meeting and at its start, with Join, Snooze (5 minutes) and Dismiss; it stays until answered.
- **Upcoming:** today's and tomorrow's scheduled meetings on the Meetings screen.

## Desktop app (F04)
- **Menu bar / tray icon:** MeetApp's icon in the Mac menu bar (Windows: the taskbar's notification area); its menu opens MeetApp, sets a status, opens Settings or quits. Closing the window keeps MeetApp running there.
- **Notification card (notice card):** MeetApp's own small card at the bottom right of the screen for a new message, an @mention, someone waiting in the lobby, a meeting invite or a meeting reminder (F13); it goes after 8 seconds (a reminder stays until Join, Snooze or Dismiss), at most 3 at once (a 4th pushes the oldest out).
- **Meeting link (`meetapp://m/<code>`):** a link that opens MeetApp at that meeting's Join a meeting form; it never joins by itself.
- **Status set by hand:** Available, Busy, Do not disturb, Be right back or Appear away, chosen from your picture or the menu bar for a time; then it goes back to automatic.
- **Do not disturb (MeetApp's own):** a status set by hand that silences notification cards; calls still ring. Not the same as the computer's Focus mode.
| **Chat people** | The people of a meeting's chat (F18): the organizer, co-organizers, invited members, and signed-in people who were in a call of the meeting. They find it in the Chat list and may write outside calls while the chat setting is On. |
