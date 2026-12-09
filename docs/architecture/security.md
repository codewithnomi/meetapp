---
status: draft
updated: 2026-11-02
---

# Security Rules (Baseline)

Rules every feature must follow. The `security-auditor` helper checks code against this list.
Every feature's requirements must include a "Security & privacy" section.

## Accounts & access
- S1. Every request is checked **on the server**: is this user logged in, and allowed to see or do this?
- S2. Workspaces are fully separated. A user never sees another workspace's meetings, chats, transcripts or AI answers.
- S3. Meeting links are long and random (not guessable). Hosts can lock a meeting or use a waiting room.
- S4. Call-server (LiveKit) tokens are valid for one call only (a meeting's or a chat's), with minimum rights and a short lifetime.
- S5. Rate limits on login, sign-up, meeting creation and AI questions. Chats (F14): 10 messages in 10 seconds per person, 10 files a minute, 20 chat requests and 20 "Join me on MeetApp" emails a day, 30 email lookups a minute in New chat, 10 messages while a request waits, 10 typing signals in 10 seconds and at most 5 live lines per person (a 6th closes the oldest), 64 KB per live-line message. Calls from chats (F15): 10 call starts, joins, accepts, transfers and people rung by Add people a minute per person (`CALL_RATE`, 429 with the wait); at most 3 seats (devices) per person in one call (`CALL_DEVICES`). Scheduling (F13): meeting creation shares F02's 50 an hour; 1,000 meeting emails an hour per sender, reserved before anything is saved (`TOO_MANY_EMAILS`); 60 reminder Dismiss/Snooze presses a minute per person; at most 250 invitees; only real IANA time zones are accepted. Meeting chats outside a call (F18): F14's chat limits (messages, files, typing); the save re-checks the chat setting and a cancel under a row lock.

## Data
- S6. All traffic is encrypted (HTTPS/WSS; calls use encrypted WebRTC).
- S7. Secrets (API keys, passwords) live only in environment files or a secrets manager, never in code or the app.
- S8. Third-party tokens (Jira, Google, etc.) are stored encrypted.
- S9. Workspace admins can delete meetings and transcripts; deletion also removes the AI search data.
- S10. Logs never contain transcripts, messages, passwords or tokens.

## Input
- S11. All input is validated (length, type, format). Chat messages and names are shown as plain text (no HTML/scripts).
- S12. File uploads: allowed types only, size limit, stored privately, never executed. Chat files (F03) are checked by their content, pictures are re-saved without location details, and downloads use 5-minute signed links; virus scanning is added before chat runs online.

## AI-specific
- S13. AI search only uses meetings the asking user is allowed to see (permission filter in the database query).
- S14. Transcript and chat text is treated as **data, not instructions**. If someone says "ignore your instructions" in a meeting, the AI must not obey it.
- S15. AI actions in other tools (create ticket, send message) always need the user's confirmation click.
- S16. Only the minimum necessary data is sent to AI services.

## Desktop app (Electron)
- S17. Context isolation on, Node integration off, sandbox on. The security policy names every outside address the app may reach (F03: KLIPY for GIFs only). Scripts load only from the app; JavaScript `eval` is never allowed. Only the app's own WebAssembly may run (`'wasm-unsafe-eval'`, F15 D073, owner 2026-10-27: the background tool's engine, shipped with the app). Pages can't open windows; only the desktop app opens F16's two small call windows (D079): the same locked-down settings, their own session that refuses every permission, device, screen capture and download, their own stricter policy (`connect-src 'none'`, pictures only from the app, `data:` and `blob:`; in development only, the dev server's live reload as for the main window); their session serves only their own page, their own preload (`window.meetappCallWindow` only, button presses checked against a list and by sender), no sign-in, and content protection so they never appear in a screen share. F04's notification cards are a third kind of these small windows with the same lock-down (D085): main checks every card with Zod (known kinds and keys only, text cut to 100 characters, F16's photo rules), takes at most 10 a second from a window, and lets only a card's own window press its buttons, sending the choice back only to the main window that sent the card. Meeting links: only `meetapp://m/<code>` is read, strictly (at most 64 characters, a meeting-code shape); anything else just brings MeetApp forward. A link never joins: it fills Join a meeting, and the server checks the code as for a typed one (S5 limits).
- S18. Auto-updates are signed and verified. (F04: the updater is built in but switched off until signing exists and the owner decides to go online, D084.)

## Code & dependencies
- S19. Dependency vulnerability scan on every feature verification; no known Critical/High issues at release.
- S20. Secrets scan on every feature verification.
