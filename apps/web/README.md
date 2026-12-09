# @meetapp/web: the app's screens

## What it is
The React app the desktop app shows: the sign-in screens, the side menu with the workspace switcher, Home, Meetings, People, Requests and invitations, Workspace settings, Join a workspace, the Calendar with New and Edit meeting (F13), and Settings (Profile and account, Appearance, Devices, Calls, Privacy; in the desktop app also General, Notifications and About, F04); a top bar with the person's picture and status menu (F04); the meeting screens (pre-join, lobby, the call, the messages that end a visit); and, since F15, calls from chats (the Calling screen, the incoming call on every screen, and the "call on another device" bar).

| Folder | What |
|---|---|
| `src/app/` | Entry (`main.tsx`; F16: `call-window-main.tsx` for the small call windows' page), app shell (`App.tsx`), translations setup, stylesheet |
| `src/pages/` | Screens: sign-in (`SignInPage`, `CreateAccountPage`, `CodePage`, `NewPasswordPage`, `TermsPage`, `BrowserSignInPage`), `HomePage`, `PeoplePage`, `RequestsPage`, `JoinWorkspacePage`, `ProfilePage`, `SettingsPage` (Appearance); F02: `MeetingsPage`, `JoinMeetingPage` (guests, from sign-in), `PreJoinPage`, `LobbyPage`, `MeetingPage`, `MeetingEndedPage`, `WorkspaceSettingsPage`; F03: the chat panel inside `MeetingPage` (`Chat*.tsx`) and Recent meetings with Open chat in `MeetingsPage` (F18: opens the chat on the Chat screen); F14: `ChatsPage` (the chat list, a conversation, New chat, Chat requests, Group details; F18: meeting chats writable there with their rules), `PrivacyPage`; F15: `ChatCallPage` (Calling, then the call), `DevicesSettingsPage`, `CallsSettingsPage`, and the Add people panel in `MeetingPage`; F16: `CallWindowPage` (the small call windows' page, from `call-window.html`; F04 also draws the notification cards there); F04: `GeneralSettingsPage`, `NotificationSettingsPage`, `AboutPage`; F13: `CalendarPage` (Day, Work week, Week, Month, details, cancel), `SchedulePage` (New and Edit meeting) and Upcoming in `MeetingsPage` |
| `src/features/auth/` | Sign-in through the desktop's main process (`window.meetapp.auth`); the screens never see the token |
| `src/features/workspaces/` | `/me` every 30 s, the open workspace, the side menu, members, invitations, join link and requests |
| `src/features/meetings/` | Meetings and joining: API hooks, the visit (ticket in memory only) and the pre-join; `call/` holds the call (livekit-client), people, reactions, sharing, shortcuts and announcements; `chat/` (F03) holds the meeting chat: messages and news, files, GIF search at KLIPY, and past meetings' chats |
| `src/features/chats/` | Chats (F14): the one live line per app (`live-line.ts`, `LiveLineProvider`: reconnects, catches up, falls back to checking every 10/30 s without Redis), the chat list and conversation hooks, typing, time labels and the folding side menu |
| `src/features/call-windows/` | F16: reports rings, the current call and missed calls to the desktop app and carries out the small windows' presses (`useCallWindows`); the call screen, lobby and Calling screen publish their state (`useCallScreen`); the speaker's live-video pictures (`frames.ts`); the small page's bridge. The small windows' page is `call-window.html` → `src/app/call-window-main.tsx` → `pages/CallWindowPage`. F17: the small call view's props (`useSmallCallView`) and "leave first" (`useLeaveFirst`, `leaveCallThen`, `LeaveFirstDialog`) |
| `src/features/call-corner/` | F17: whether the small call view is up, whether a call runs, and its Leave; the app's frames and sign-out read it without depending on the calls |
| `src/app/meeting-routes.tsx`, `focus.ts`, `session-calls.ts` | F17: the signed-in meeting paths (`CallPlace`; pre-join during a call); focus to the new screen's title, never the hidden call; a change of who is signed in leaves and clears the call |
| `src/app/CallHost.tsx` | F17: keeps the lobby, meeting or chat call mounted while the person browses (D091); full on its own path with the side menu beside it, hidden elsewhere with the small call view at the bottom right; the "call ended" banner |
| `src/features/calls/` | Calls from chats (F15): start and join, the incoming calls and their ringtone (generated sounds, D074), answering, call notes, the "call on another device" bar, shared query keys |
| `src/features/devices/` | Device choices for calls and meetings (moved from `meetings/` in F15): remembered camera, microphone and speakers, the preview, level meter and Test speakers, and the background effects (blur and 8 pictures, D073) |
| `src/features/profile/` | Name and photo changes, the Settings frame |
| `src/features/status/` | F04: the picture's status menu, "for how long" in local time, `GET`/`PUT /me/status` |
| `src/features/notifications/` | F04: Settings → Notifications' switches (F13 adds Meeting invites) (all on while they can't load) |
| `src/features/notices/` | F04: notification cards: the rules for messages and mentions, merging, the chime, lobby cards, the chat shown in front |
| `src/features/scheduling/` | F13: the calendar's data and live refresh, the form's values and checks, times and dates in the computer's language, region and first day of the week, reminder and invite cards (`useSchedulingNotices`), and the Upcoming list. Routes in `src/app/calendar-routes.tsx` |
| `src/features/desktop-app/` | F04: tray commands, start at login, meeting links, About (desktop bridge only) |
| `src/features/appearance/` | Theme and accent: saved on this computer and to the account, applied to `<html>` before the first paint, follows the computer's light/dark when "Same as my computer" is chosen |
| `src/features/api/` | One client for the backend: 10-second limit, error codes, files sent as they are |
| `src/features/flags/` | `useFlag("key")`: asks the backend every 15 s; unknown or failed means off |
| `src/locales/en.json` | Every visible text |

`public/backgrounds/` holds the 8 background pictures and the background model (F15, see its `LICENSES.md`); the background engine is copied from the installed package when the app is built (`vite.config.ts`).

The backend address is `VITE_API_URL` in the root `.env` (default http://127.0.0.1:3000).

## Run it
- Normally `pnpm dev` (project root) shows it inside the desktop app.
- Alone in a browser: `pnpm --filter @meetapp/web dev` → http://127.0.0.1:5173.
- Build: `pnpm --filter @meetapp/web build` (output in `dist/`, fonts bundled, nothing loaded from the internet).

## Test it
Part of `pnpm test` and `pnpm test:unit` (project "web", simulated browser). The real-window tests are in `tests/e2e/desktop` (`pnpm test:e2e`).
