---
status: draft
updated: 2026-10-21
---

# MeetApp: Complete Feature Plan

This is the full plan of **everything the app will do** and **the order we build it in**.
Each feature has an ID (F00, F01…). Each one gets its own detailed spec in `docs/specs/` before any code is written.

## How every feature is built (same 5 steps each time)
| Step | What happens | Your part |
|---|---|---|
| 1. Requirements | Claude writes **what** the feature does as a list of checkable promises | Answer a few questions, say "approved" |
| 2. Design | Claude writes **how** it will work (screens, data, security) | Read the short summary, say "approved" |
| 3. Tests + steps | Claude writes the test cases, then small build steps | Say "approved" |
| 4. Build | After your **"go ahead"**: one step at a time, tests first, all tests re-run each time | Try it when Claude says it's ready |
| 5. Verify | Automatic: all tests, every promise, security, code quality, UI and docs | Read the result. ✅ = done |

You only ever need to type **`/next`**.

---

## Phase 0: Foundation
*Result: the base everything else stands on. You can open an empty desktop app window, switch themes, and see the design pieces.*

### F00 Foundation
- One command starts everything on your Mac
- Light / dark / system theme + 8 accent colors (sky blue default)
- Gallery of basic UI pieces (buttons, inputs, avatars, icons…)
- Automatic tests, code-quality rules, security scans, GitHub checks
- Error tracking (optional, free), feature flags, getting-started guide
- **Depends on:** nothing · **Size:** medium

---

## Phase 1: A working Teams-style app (desktop)
*Result: you and others can sign in, start or schedule a meeting, and talk with audio, video, screen share and chat, from the desktop app.*

### F01 Accounts & workspaces
- Sign up / sign in with **email, Google or Microsoft**
- Email verification, forgot password, sign out everywhere
- Every user gets a **personal space**; companies create a **workspace** and invite teammates by email or link
- Roles: owner, admin, member
- Profile: name, photo, theme and color choice (saved to the account)
- **Depends on:** F00 · **Size:** large

### F02 Meetings & calling
- **Meet now** or get a meeting link to share; join by link, or by meeting ID and passcode (works like Microsoft Teams, D053)
- Pre-join screen: check camera, mic and speakers; pick devices; join muted
- Audio + video for up to **100 people**; grid view, speaker view, pin someone
- **Screen sharing** (whole screen or one window)
- Mute / camera off, raise hand, emoji reactions, who's-speaking highlight
- **Organizer controls** with co-organizers and presenters: lobby, admit/deny, mute others, remove someone, lock meeting, end for all
- Guests without an account can join by link (unless the workspace's owner or an admin turns guests off)
- Noise suppression, automatic reconnect on bad network, connection-quality indicator
- **Depends on:** F01 · **Size:** large

### F03 In-meeting chat
- Text chat for everyone in the meeting (no private messages inside it, as in Teams, D057)
- Send files and images (size limit, safe file types only)
- Emoji, reactions, replies, formatting with code blocks, pinned messages, polls, GIFs and stickers, as in Teams (D057)
- Chat saved with the meeting afterwards
- **Depends on:** F02 · **Size:** medium

### F14 Chats (one to one and groups)
Like the Teams **Chat** screen (owner, 2026-10-21, D062): a chat list on the left (Unread, Chats, Meeting chats filters; each with name, last message, date) and the conversation on the right.
- **One-to-one and group chats** that stay (not only during a meeting); name a group, add or remove people, leave
- **Who you can chat with:** in an organization workspace, its members (search the people list); with a personal account, people you add as **contacts** (by email, they accept), as Teams does for personal accounts (details settled in the requirements)
- **Meeting chats** in the same list (F03's chat after the meeting)
- Everything F03 chat has: rich text and code, emoji, GIFs, stickers, reactions, replies, edit and delete, files, pins, polls; plus unread counts, "seen", typing indicator, mentions, and quick replies (as in the screenshot: "Any time", "Cheers!")
- **Depends on:** F01, F03 · **Size:** large

### F15 Calls from chat (audio and video)
- Start an **audio or video call** from any one-to-one or group chat, as in Teams; the other person's app rings (accept or decline), missed calls show in the chat
- Uses F02's calling (call server, devices, sharing, quality); a call's chat is the chat it started from
- Add people to a running call
- Settings: choose microphone, speaker and camera with a live preview; background blur and built-in background pictures (also in meetings); choose from 5 ringtones (owner, 2026-10-27)
- **Depends on:** F02, F14 · **Size:** large

### F16 Calls while MeetApp isn't in front
As in Teams: an incoming call rings in a small window above every app; a Mac notification for missed calls (Call back); a mini call window during a call or meeting while another app is in front. Both windows can be dragged and remember their place. (D078)

### F17 Browse during a call
As in Teams: during a call or meeting, the person can open Chat, Meetings, Settings and other screens while the call keeps running in a small call view inside MeetApp (click it to go back). A meeting link clicked during a call shows that meeting's pre-join; Join leaves the current call first (MeetApp has no hold). (D088)
- **Depends on:** F02, F15, F16 · **Size:** medium

### F04 Desktop app
- Installable app for **Mac and Windows** (unsigned for now, D017)
- Clicking a meeting link opens the desktop app (`meetapp://` links)
- Desktop notifications (meeting starting, someone's waiting, mentions)
- Remembers window size; runs smoothly in the background during calls
- Ringing when MeetApp is fully closed (keeps running in the background; F16 rings only while it runs, D078)
- Auto-update (ready, turned on when we go online)
- **Depends on:** F02 · **Size:** medium

### F13 Scheduling & calendar
- Schedule a meeting for a date and time (one-off or repeating)
- Invite people by email; they get a calendar invite (works with Google Calendar, Outlook, Apple Calendar)
- Upcoming meetings list on the home screen, with reminders
- Later: two-way sync with Google/Outlook calendars
- Follow-up right after F13 (D096): invited people can read and write in the meeting chat before the meeting, as in Teams (F18)
- **Depends on:** F01, F02 · **Size:** medium

### F18 Meeting chat before and after
As in Teams, a meeting's chat is a lasting conversation: invited members chat before a scheduled meeting, the same chat shows during it, and people keep writing after it ends (chat setting On). A repeating meeting has one chat. (D096, D098)
- **Depends on:** F03, F13, F14 · **Size:** small

---

## Phase 2: AI notes
*Result: every meeting gets live captions with names, and a clean set of minutes afterwards.*

### F05 Live transcription
- Host turns AI notes on/off; **everyone sees a clear "Transcription on" notice** (legal requirement)
- Live captions with the speaker's name, under 2 seconds delay
- Full transcript saved after the meeting, each line with name and time
- Project and product names spelled correctly (uses persona keywords later in F08)
- After the meeting, a higher-accuracy clean-up pass of the transcript
- **Depends on:** F02 · **Size:** large

### F06 Minutes & meeting library
- After the meeting: **summary, key topics, decisions, action items (who, what, by when), open questions**
- Minutes emailed to participants (optional)
- **Meetings library:** all past meetings with minutes, transcript, chat and participants; search by title, date or person
- Edit minutes; share with people who weren't there
- **Depends on:** F05 · **Size:** medium

---

## Phase 3: AI assistant
*Result: you can ask questions about any meeting you had, the AI knows your context, and action items become tickets in one click.*

### F07 Ask AI
- Chat with the AI about your past meetings: *"Has anyone discussed the deployment date for feature XYZ?"*
- Every answer shows its **sources**: which meeting, who said it, at what time. Click to jump there
- Says "I couldn't find that" instead of inventing answers
- Only searches meetings you're allowed to see
- Ask about one meeting or all of them; filter by date or person
- **Depends on:** F06 · **Size:** large

### F08 Persona
- Describe yourself: company, role, projects, product ("I'm a full-stack developer at Aria working on…")
- Workspace-level company description shared by everyone in the company
- AI uses it to personalize minutes ("what matters to me") and answers
- Improves transcript spelling of your project names
- **Depends on:** F07 · **Size:** small

### F09 Integrations (MCP)
- Connect tools: **Jira, Linear, GitHub, Slack, Notion** (more later)
- **Create a ticket from an action item in one click.** The AI fills it in, and you confirm before it's sent
- Ask AI can use connected tools ("create tickets for all my action items from today")
- Disconnect anytime; connection details stored encrypted
- **Depends on:** F06, F07 · **Size:** large

---

## Phase 4: More platforms & business
*Result: MeetApp works in the browser and on phones, can take payments, and can run AI privately.*

### F10 Web app, billing & admin
- Full app in the **browser** (same features as desktop)
- **Free and paid plans**, payments, invoices
- **Admin console:** members, roles, AI settings, data retention (how long transcripts are kept), usage
- Data export and account deletion (privacy law)
- **Depends on:** F01–F09 · **Size:** large

### F11 Mobile app (Flutter)
- iPhone and Android, **same look on both**
- Join and host calls, chat, see minutes, Ask AI
- Push notifications; "Sign in with Apple" added (App Store rule)
- **Depends on:** F10 · **Size:** large

### F12 Local AI mode
- Option to run transcription (Whisper) and AI (Ollama) **on your own computer**: private and free
- Choose at install or in settings; the app is honest that local AI is less accurate
- **Depends on:** F05–F07 · **Size:** medium

---

## Later ideas (not planned yet)
Meeting **recording** (video files) · background blur / virtual backgrounds · breakout rooms · Teams-style **teams and channels** (after F14) · live translation · whiteboard · end-to-end encryption · webinars · Linux desktop app.

Noted by the owner during the F02 look check (2026-10-20), for after a first usable version (MVP):
- ~~People search and chat outside meetings~~: now planned as **F14 Chats** and **F15 Calls from chat** (owner, 2026-10-21, D062).
- **AI writing help in chat (owner, 2026-10-20):** a **Rewrite with AI** button on a message being written, with tones (Friendly, Professional, Short, Formal, Apologetic). In one-to-one chat: **Write reply with AI** (reads the conversation and drafts a reply) and ready-to-send suggestions that fit the last message (e.g. someone asks for a quick call: "Yes, please", "I'm free now", "Just a minute", "Can we do it later?"). Rewrite comes after Ask AI (F07) in the meeting chat; reply suggestions come with one-to-one chat.
- **Chat translation (owner, 2026-10-20):** the AI detects a message's language and shows a translation (English by default) under the original in the same bubble; each person can choose their language, and every message is translated into it. Built with the AI features (after F05), using the same AI service as the transcripts.
- **In-call messages as toasts:** "X muted you", "Your share ended", unplugged devices and similar messages as small cards that slide in over the videos and close by themselves after a few seconds (today they are larger cards above the videos).
- **Screen sharing like Teams:** a red border around the shared screen (seen only by the sharer), a "You're sharing" bar with **Stop sharing** in the meeting window, and a small floating sharing bar on top of other apps.

## The build order at a glance
```
F00 → F01 → F02 → F03 → F14 → F15 → F16 → F04 → F17 → F13 → F18      (Phase 1: working Teams-style app)
    → F05 → F06                        (Phase 2: AI notes)
    → F07 → F08 → F09                  (Phase 3: AI assistant)
    → F10 → F11 → F12                  (Phase 4: web, mobile, business, local AI)
```
F13 (scheduling), F14 (chats) and F15 (calls from chat) have higher numbers only because they were added later. It's built in Phase 1. Build order follows `docs/specs/INDEX.md` from top to bottom.
