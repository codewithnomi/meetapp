# Decisions Log

Each important decision, with the reason. New decisions go at the bottom.
Status: **accepted** (decided) or **proposed** (waiting for the owner's OK).

---

### D001: Documents first, code second
- **Status:** accepted (2026-10-09, owner)
- **Decision:** Every feature gets a written spec, approved by the owner, before any code.
- **Why:** The owner isn't a programmer and Claude's memory resets between sessions. Written documents keep everything clear and nothing gets lost.

### D002: Desktop app first
- **Status:** accepted (2026-10-09, owner)
- **Decision:** Build order: desktop, then web, then mobile.

### D003: Electron for the desktop app (not Tauri)
- **Status:** accepted (2026-10-09, owner)
- **Decision:** Use Electron.
- **Why:** Electron includes Chrome's calling engine (WebRTC), which is the most tested one. It's also what Discord and Slack use. Tauri uses each operating system's own browser engine, and calling support there is inconsistent (weak on Linux). Call quality depends mostly on the call server and the internet connection, not on the app framework.
- **Downside:** bigger app size (~100 MB) and more memory. We accept this for call quality.

### D004: LiveKit as the call server, self-hosted
- **Status:** accepted (2026-10-09, owner)
- **Decision:** Use LiveKit (open source). Run it ourselves in Docker on the owner's computer during development (D017), and on our own servers later.
- **Why:** Built for large meetings (sends each viewer only the video quality they need). Running it ourselves on cheap servers is the biggest cost saving, since internet traffic is the main cost of video calls.

### D005: TypeScript as the main language, Python only for AI
- **Status:** accepted (2026-10-09, owner; updated by D019: mobile uses Flutter/Dart)
- **Why:** One language for desktop, web and backend means less to learn and maintain. Python has the best speech/AI tools.

### D006: PostgreSQL + pgvector instead of a separate vector database
- **Status:** accepted (2026-10-09, owner)
- **Why:** One database for everything is cheaper and simpler. pgvector handles millions of transcript pieces. We can move to a dedicated vector database (e.g. Qdrant) later if needed.

### D007: Transcribe each person's audio separately
- **Status:** accepted (2026-10-09, owner)
- **Why:** This gives 100% correct speaker names without guessing. Known limitation: if several people share one microphone in a meeting room, they appear as one speaker.

### D008: Cloud AI by default, local AI as an option
- **Status:** accepted (2026-10-09, owner)
- **Decision:** Default is Deepgram (speech-to-text) and Claude (AI). Optional "Local AI mode" uses Whisper and Ollama on the user's computer.
- **Why:** Cloud gives the best quality, and transcript quality is critical. The local option is for privacy-focused customers. Local AI answers are weaker, and the app will say so.

### D009: AI actions always need user confirmation
- **Status:** accepted (2026-10-09, owner)
- **Why:** Creating tickets or sending messages in other tools must never happen by mistake.

### D010: Every feature is tested and security-checked before it's called done
- **Status:** accepted (2026-10-09, owner)
- **Decision:** Test cases are written as `tests.md` before coding. Automated tests are written with the code. When a feature's last task is done, `/spec-verify` automatically runs **all** tests (old features too), checks every acceptance criterion, and runs a security audit.
- **Why:** to catch errors and security holes early, and to make sure new features never break old ones.
- **Tools:** Vitest (TypeScript tests), pytest (Python tests), Playwright (clicking through the real app), `pnpm audit` / `pip-audit` (vulnerable libraries), gitleaks (leaked secrets). Later: run all of this automatically on every code upload (GitHub Actions).

### D011: Atomic Design for the React UI, shared design system
- **Status:** accepted (2026-10-09, owner)
- **Decision:** UI built in levels (tokens → atoms → molecules → organisms → templates → pages) in a shared `packages/ui`, documented in Storybook. Rules in `docs/engineering/frontend.md`, enforced by a lint rule and the `ui-reviewer` helper.
- **Why:** consistent look, reusable parts across desktop/web, easier testing and documentation.

### D012: Frontend libraries
- **Status:** accepted (2026-10-09, owner)
- **Decision:** Tailwind CSS + CSS-variable tokens, Radix UI (accessible base parts), TanStack Query (server data), Zustand (app state), React Hook Form + Zod (forms), i18next (languages), Storybook (component docs).
- **Why:** widely used, well documented, accessible, and Claude knows them very well.

### D013: GitHub + CI checks on every change
- **Status:** accepted (2026-10-09, owner)
- **Decision:** private GitHub repo, branch + Pull Request per task, Conventional Commits, GitHub Actions running build, lint, tests, security scans and the Storybook build. Nothing reaches `main` without passing.
- **Why:** catches problems automatically, before they reach users.

### D014: Three environments: local, staging, production
- **Status:** accepted (2026-10-09, owner)
- **Why:** test safely online (staging) before real users see changes.

### D015: Monitoring with Sentry + Prometheus/Grafana
- **Status:** accepted (2026-10-09, owner)
- **Why:** see crashes, call quality and costs in real time; LiveKit supports Prometheus natively.

### D016: Foundation feature (F00) before user features
- **Status:** accepted (2026-10-09)
- **Why:** project setup, CI, design system basics and environments must exist before F01, so every feature is built the production-grade way from the first line.

### D017: Free way first, nothing deployed yet
- **Status:** accepted (2026-10-09, owner)
- **Decision:** During development everything runs **on the owner's computer** and uses only free tools:
  - Call server (LiveKit), database and Redis run locally in Docker (free).
  - GitHub free plan for code and automatic checks (CI).
  - Desktop app is **not signed** for now (no Apple/Windows certificates). On Mac you open it with right-click → Open the first time. Signing is only needed before giving the app to real users.
  - No domain: meetings are tested locally (`localhost`).
  - AI features: use free options first: **local Whisper** (speech-to-text) and **Ollama** (local AI) on the owner's computer, plus free starting credits from cloud providers (e.g. Deepgram) where available. Claude API needs paid credits; ask the owner before using it.
  - Sentry free plan for error tracking when needed.
- **Why:** prove the product works before spending money.
- **Later:** paid accounts (Apple Developer, code signing, hosting, domain) when we're ready for real users.

### D018: Themes: light/dark + user-selectable accent color, sky blue by default
- **Status:** accepted (2026-10-09, owner)
- **Decision:** Every user can choose **light, dark, or "same as my computer"**, and an **accent color** from 8 options: sky blue, blue, purple, pink, red, orange, green, teal. Default: **sky blue**. The choice is saved to the user's account, so it follows them across devices (until F01 adds accounts, it's saved on the device only).
- **How:** all colors are design tokens (CSS variables); changing the theme just swaps the variables. Every accent color is checked for readable contrast in both light and dark mode.
- **Logo:** placeholder until a logo is chosen.

### D019: Flutter for the mobile app (not React Native)
- **Status:** accepted (2026-10-09, owner)
- **Decision:** The iPhone/Android app (F11) is built with **Flutter**.
- **Why:** The owner had bad experiences with React Native, where a design fixed for iPhone breaks on Android. Flutter draws every pixel itself, so screens look identical on both. LiveKit has an official Flutter SDK, so call quality is the same.
- **Keeping things consistent across languages:**
  - **Design tokens** (colors, spacing, fonts, themes from D018) live in one shared file and are automatically converted to CSS (desktop/web) and a Dart theme (mobile).
  - The mobile app talks to the backend through an **API client generated automatically** from the backend's OpenAPI description, so it can't drift from the server.
  - Atomic Design applies in Flutter too (atoms, molecules, organisms as widgets).
- **Why not Flutter for desktop and web too:** the desktop calling engine in Electron (Chrome's) is more proven for big calls and screen sharing, and Flutter web apps are heavy and weaker for text-rich pages (transcripts, minutes). We keep Electron/React for desktop and web.
- **Downside:** mobile code is in a second language (Dart) and can't reuse React components. Acceptable, since mobile comes last (Phase 4).

### D020: Sign in with Google and Microsoft (plus email)
- **Status:** accepted (2026-10-09, owner)
- **Decision:** Users can sign up / sign in with email, **Google** or **Microsoft** accounts (Microsoft covers work accounts too, important for companies). Built with Better Auth; both providers are free to set up. Detailed in the F01 spec.
- **Note:** when the iPhone app ships (F11), Apple requires **"Sign in with Apple"** too if other social logins are offered. It's planned for then.

### D021: Clean code and design patterns are enforced
- **Status:** accepted (2026-10-09, owner)
- **Decision:** `docs/engineering/code-quality.md` defines principles, patterns (Repository, Service layer, Dependency injection, Strategy/Adapter, Factory, Observer, Atomic Design) and hard limits (function/file size, complexity, duplication, no `any`, no unused code). Enforced by a Claude hook after every edit, CI on every Pull Request, and the `code-quality-reviewer` helper in `/spec-verify`.
- **Why:** the app must stay easy to change as it grows.

### D022: Added features from the production-readiness review
- **Status:** accepted (2026-10-09)
- **Decision:** Added **F13 Scheduling & calendar** (Phase 1), **host controls** (waiting room, mute others, remove, lock) to F02, a **meetings library** to F06, a **personal workspace** for individual users to F01, and **`meetapp://` links that open the desktop app** to F04.
- **Why:** these are expected by anyone coming from Teams/Zoom.

### D023: Production essentials added to the foundation
- **Status:** accepted (2026-10-09)
- **Decision:** Local fake inbox (Mailpit) for emails, feature flags, visual screenshot tests, license checks, Dependabot updates, and a TURN relay for calls behind firewalls (when online). Privacy-friendly analytics with F10.
- **Why:** standard practice for production apps; all free.

### D024: Claude enforces the rules with hooks, not just instructions
- **Status:** accepted (2026-10-09)
- **Decision:** Hooks block code edits before the owner's go-ahead, block commits/pushes to `main` and force pushes (instead of GitHub branch protection, which free private repos lack), and notify the owner on the Mac when input is needed. Code map in `docs/engineering/project-structure.md`; each app gets its own small CLAUDE.md in F00.
- **Why:** written rules can be forgotten in long sessions; hooks can't be.

### D025: Infrastructure stages and tool versions
- **Status:** Stage 1 accepted, rest proposed (2026-10-09)
- **Decision:** See `docs/architecture/infrastructure.md`. Everything local for now; tool versions locked with mise (**Node 24 LTS**, since Node 20 on the owner's Mac is past end-of-life; Python 3.12); MinIO for local file storage (later replaced by RustFS, D035); LiveKit Cloud free tier when testing calls with people elsewhere; Hetzner + Cloudflare when going live.

### D026: Automatic commit, push and Pull Request
- **Status:** accepted (2026-10-09, owner)
- **Decision:** Claude commits and pushes after every finished task (feature branch `feat/FXX-name`). When `/spec-verify` passes, Claude opens the Pull Request automatically and waits for CI; the owner clicks **Merge**. A failed verification never opens a PR. Document-only changes are pushed/PR'd by `/save-progress`. Pushes to `main` and force pushes stay blocked by a hook.
- **Why:** nothing is lost, no extra commands for the owner; the merge click is the last human check (free private repos have no branch protection).

### D027: Monitoring from day one: Gatus (status page, see D030), Prometheus, Grafana, Loki, Tempo (OpenTelemetry), optional Sentry
- **Status:** accepted (2026-10-09, owner)
- **Decision:** Built in F00 as a local Docker "monitoring" profile, then reused unchanged on servers. Status page = what's down; dashboards, logs and traces = why. Alerts via notification/email. Claude reads them through `/diagnose`.
- **Why:** the owner wants to see in real time what is down and why, and problems are cheaper to fix when caught early.

### D028: Database access for Claude via Postgres MCP (read-only)
- **Status:** accepted (2026-10-09)
- **Decision:** `postgres-mcp` in restricted (read-only) mode, connected only to the local database. Claude can inspect tables, data, slow queries and indexes, but cannot change or delete anything. Schema changes only through migration files (a hook blocks editing old migrations).
- **Later MCPs:** Sentry MCP (when a Sentry account exists) and Grafana MCP (query metrics/logs) are added when those services are in use.

### D029: Design first: design system, then screens, then code
- **Status:** accepted (2026-10-09, owner)
- **Decision:** Before coding, the look is designed with Claude's design tools and approved by the owner:
  1. **Design system** (colors in light/dark with 8 accents, fonts, spacing, Atomic components): https://claude.ai/artifact/K9GV7yg9Y4QkNJ7VgAb3PJ
  2. **Screen designs** on a design canvas (sign in, home, pre-join, meeting room, minutes, Ask AI, settings): https://claude.ai/artifact/7Arjr3rCB8iTMM5KA3XXDJ
     - F01 "Accounts and workspaces" section (11 screens: password step, create account, code entry, new password, workspace switcher, create workspace, join a workspace, people, requests and invitations, profile and account, invitation web page) approved by the owner on 2026-10-11.
  F00 then builds `packages/design-tokens` and the atoms **exactly** from the approved design system; each feature's design.md links its screens. `ui-reviewer` checks built screens against them.
- **Fonts:** Figtree (interface) + JetBrains Mono (codes, timestamps), both free (Google Fonts).
- **Why:** changing a design takes minutes; changing built code takes hours.

### D030: F00 tooling choices
- **Status:** accepted (2026-10-09, owner approved the Gatus change)
- **Decision:** **Gatus** instead of Uptime Kuma for the status page (configured from a file kept in Git, alerts by email/webhook); **Grafana Alloy** to collect logs/traces/container metrics; **MinIO** pinned to an exact release (its community Docker images are no longer updated); **electron-vite** to build the desktop app; **React 19**; **Tailwind v4** with a theme generated from the design tokens; **Lucide** icons (mapped to the design system's icon names); fonts bundled via **fontsource**; **gitleaks** run from its Docker image (nothing installed on the Mac); **husky + lint-staged** for commit checks; **Semgrep** community rules in CI.
- **Why:** all free, widely used, configured as code, and they keep the owner's Mac clean.

### D031: Merge guard on GitHub's free plan
- **Status:** accepted (2026-10-09, owner)
- **Decision:** Stay on the free plan. Claude never opens or recommends merging a Pull Request with a failing check, and failing runs post a "Do not merge" comment. GitHub Pro (~$4/month, hard block) can be added later.

### D032: Architecture review: guard rails for smooth development
- **Status:** accepted (2026-10-09)
- **Decision:** A session-start hook puts mise's locked tools on Claude's PATH. `progress.md` is kept short (5 newest sessions; older entries go to `docs/history/`). Every hook has automated tests (`tools/hooks.test.ts`). Code edits also require a feature with approved tasks in progress. Context7, Playwright and Postgres MCP are enabled for the project. The lint hook uses a cache. New skills: `/fix-ci`, `/deps-update`, `/add-dependency`, `/db-migration`. VS Code extension recommendations added.
- **Why:** remove the recurring sources of friction (wrong tool versions, context bloat, silent hook breakage, stale library knowledge, CI and dependency toil, risky database changes) before they cost development time.

### D033: Build pace: pause at milestones
- **Status:** accepted (2026-10-09, owner)
- **Decision:** During building, Claude continues from task to task on its own (each tested, committed, pushed, with a one-line update) and pauses only at milestones the owner can see or try, on failures it can't fix, or when a decision, cost or install is needed. Milestone tasks are marked "(milestone)" in tasks.md.

### D034: TypeScript 7 for type checks, TypeScript 6 for lint tools; ESLint 9
- **Status:** accepted (2026-10-10, made during F00 T2; owner informed)
- **Decision:** Type checking uses **TypeScript 7** (the new, much faster compiler), installed under the name `@typescript/native`, so `tsc` is TypeScript 7. Lint and analysis tools (typescript-eslint, knip, dependency-cruiser) need the older TypeScript programming interface, so the `typescript` package name points to Microsoft's official compatibility package **`@typescript/typescript6`** (set in `pnpm-workspace.yaml`). This is the setup typescript-eslint itself recommends. **ESLint 9** (still maintained) is used instead of ESLint 10, because the accessibility plugin `eslint-plugin-jsx-a11y` does not support ESLint 10 yet.
- **Why:** typescript-eslint refuses to run on TypeScript 7. This keeps fast type checks and working lint rules. Revisit when typescript-eslint supports TypeScript 7 (their issue #10940) and jsx-a11y supports ESLint 10; `/deps-update` checks this.

### D035: RustFS replaces MinIO for local file storage
- **Status:** accepted (2026-10-10, made during F00 T4; owner informed). Changes part of D030.
- **Decision:** Local file storage uses **RustFS** (`rustfs/rustfs`, Apache-2.0 license, version 1.0.1), pinned by version and digest. It speaks the same "S3" language as Cloudflare R2, uses the same ports (9000 for the app, 9001 for a web file browser) and keeps files in a named Docker volume. The app's bucket is created by the storage service's own health check, so "healthy" means "ready to use" and no extra setup container is needed.
- **Why:** MinIO's free Docker images are no longer available: the Docker Hub copy was removed and its other registry now requires a login. RustFS was built as a drop-in replacement for MinIO. SeaweedFS (also free) was the alternative; it is older but less of a drop-in. Because the app only talks "S3", switching storage later needs no code changes.

### D036: Sentry 11 privacy settings, and observability details
- **Status:** accepted (2026-10-10, made during F00 T9; owner informed)
- **Decision:** Sentry 11 removed `sendDefaultPii` and now collects user info, cookies, headers, request bodies and more **by default**. MeetApp sets Sentry's `dataCollection` with **every category off**, and still strips request data, cookies, headers and user in `beforeSend` as a second safety net. Sentry 11 also no longer sets up its own tracing, so the design's "skip OpenTelemetry setup" option is unnecessary. Tracing and Sentry start from `apps/api/src/instrumentation.ts`, loaded before the backend, and only when their setting is filled in.
- **Why:** error reports must never contain personal data (security rule S10, AC-F00-22). Relying on a changed default would have silently sent it.

### D037: Design system fix: dark control borders reach 3:1
- **Status:** accepted (2026-10-10, owner approved)
- **Decision:** In the approved design system, dark-mode `line-strong` changes from #5d6b7b to **#637282**. Published as design system version 8; `packages/design-tokens/tokens.json` copied from it (new SHA-256 in the package README).
- **Why:** the contrast check in F00 T10 found dark `line-strong` on `surface-raised` at 2.88:1, below the 3:1 that both WCAG and the design system's own text require for control borders. #637282 gives 3.18:1 and looks almost identical.

### D038: Cheaper models for simple helper jobs
- **Status:** accepted (2026-10-10, owner approved)
- **Decision:** each helper names its model. **Haiku** (fast, cheapest): `docs-keeper`, `/spec-status`, `/save-progress`. **Sonnet** (middle): `test-writer`, `ui-reviewer`, `code-quality-reviewer`, `ac-verifier`. **Opus** (most capable): `security-auditor`, `spec-reviewer`, and the main conversation (design, building, hard bugs).
- **Why:** saves usage on routine checks and status updates; security and spec gaps are where a miss costs most, so they keep the strongest model.
- **Risk:** a cheaper reviewer may miss something. spec-verify still runs the Opus security audit before any feature is `done`; if a cheaper helper misses things, move it back up.

### D039: Desktop app built with plain Vite instead of electron-vite
- **Status:** accepted (2026-10-10, owner chose it during F00 T15). Changes part of D030.
- **Decision:** `apps/desktop` builds its main process (ES module) and preload (CommonJS) with Vite 8's own build API in a small script. The screens are built and served by `apps/web` as they already are: in development Electron loads the Vite dev server (127.0.0.1:5173); otherwise it serves `apps/web/dist` from the `app://meetapp` scheme.
- **Why:** electron-vite's stable release (5.0) supports Vite only up to 7, and our screens use Vite 8. Its Vite 8 version is still a beta that changed six times in two weeks. The replacement is about 50 lines we own, using only stable tools.
- **Cost:** none. Packaging (F04) uses electron-builder on the built output either way.

### D040: Desktop privacy and security hardening from the T15 audit
- **Status:** accepted (2026-10-10, F00 T15; owner informed).
- **Decision:**
  - **Crash reports (Sentry, only with `SENTRY_DSN`):** no Sentry bridge in the pages (no injected preload, no `sentry-ipc://` scheme); native crash dumps off (they hold raw memory that can't be cleaned); console messages never collected; addresses in reports cut to their origin; every data category off (D036).
  - **Development settings** (`MEETAPP_RENDERER_URL`, `MEETAPP_USER_DATA_DIR`, `VITE_API_URL`) are ignored by the packaged app; a dev server must be on this computer, and the backend must be on this computer or use https.
  - **Extra guards:** redirects and frame navigation checked like navigation; download requests refused (camera, microphone and screen: see the F02 update below); screen-share requests refused (**updated by F02 T10, 2026-10-15:** camera, microphone and screen capture are allowed only for the app's own page in the window's top frame; the screen goes only to the source chosen in our picker, once, within 10 seconds, never with computer sound; speaker choice allowed for the same page; **added 2026-10-19 (F02 verification):** writing to the clipboard (`clipboard-sanitized-write`, for the Copy buttons) for the same page, never reading it; every other permission and every other site still refused; the CSP's `connect-src` adds the call server); `form-action 'none'` added to the CSP; app:// answers only for host `meetapp` and never follows a shortcut out of the screens' folder; `app.enableSandbox()`.
  - **Lint tools are devDependencies** of `@meetapp/config`, so `pnpm audit --prod` reports only what ships. `handlebars` is forced to ≥ 4.7.10 (2 critical fixes).
  - **Accepted for now (development tools only, never shipped):** `braces` ≤ 3.0.3 inside the lint plugin (slowdown risk, no fixed version exists yet); an old `esbuild` inside drizzle-kit (the issue only affects esbuild's own dev server, which we don't run). Re-checked by `/deps-update`.
- **Why:** the security audit of T15 found these; none were critical in our code, all were small to fix now.
- **For F04 (packaging):** Electron fuses `RunAsNode` off, `EnableNodeOptionsEnvironmentVariable` off, `EnableNodeCliInspectArguments` off, `EnableEmbeddedAsarIntegrityValidation` on, `OnlyLoadAppFromAsar` on, `EnableCookieEncryption` on, `GrantFileProtocolExtraPrivileges` off; hardened runtime with only camera and microphone entitlements; DevTools off when packaged; signed updates (S18). For F02/F03: camera and microphone through an allow-list by permission and origin; outside links from chat through a confirmation.

### D041: How local monitoring collects, alerts and is tested
- **Status:** accepted (2026-10-10, F00 T20; owner informed). Refines D030.
- **Decision:**
  - **One collector:** Grafana Alloy gathers every number (the backend, LiveKit, and its built-in exporters for PostgreSQL, Redis, containers and the Docker disk) and pushes it to Prometheus, which only stores. No separate postgres-exporter or redis-exporter images. File storage (RustFS) has no metrics endpoint, so only the status page watches it.
  - **Only MeetApp's containers:** logs and CPU/memory are collected only from containers of the `meetapp` Docker project. Other programs the owner runs in Docker (e.g. Open WebUI) are never read.
  - **Alert timing:** checks every 30 s, alert after **3** failed checks in a row (60–90 s after a stop = "down for more than a minute"), "recovered" after 2 good checks. The design's earlier `2` would have alerted after only 30–60 s.
  - **Older `.env` files are filled in:** `pnpm dev`, `pnpm test` and `pnpm monitoring` add any setting that `.env.example` has and `.env` lacks (with its comment), and say so. Existing values are never changed. Without this, Docker refuses to start anything once a new setting is added.
  - **Slow checks run separately:** the monitoring checks (TC-F00-84 to 89) stop services and wait for alerts, about 12 minutes, so they run with `pnpm test:monitoring`, not in `pnpm test` or CI. Fast unit tests check the settings files on every run.
  - **Access, local only (narrowed in T-fix-2):** Alloy is no longer privileged and no longer reads the whole disk. To read container numbers it still needs the Docker and containerd sockets (Docker Desktop's cAdvisor can't work without containerd), and either socket allows full control of Docker. A read-only Docker proxy was considered and left out, because the containerd socket would still give the same power. Accepted only because this is local and optional; revisit before anything runs online. "Only MeetApp's containers" is a filter in Alloy's settings, not a hard wall. Prometheus (9090) and the Alloy page (12345) have no login and no web-address check: on this Mac only, and accepted for local use; Grafana is the only one that enforces 127.0.0.1. Before anything runs online, they go behind a login.
  - **Other T-fix-2 protections:** a read-only `meetapp_monitor` database login (pg_monitor) for the monitoring; container logs cleaned in Alloy (emails and secrets masked, database error details dropped) and PostgreSQL errors logged briefly (a value inside an error message is masked by the cleaning step); secrets in web addresses hidden in logs and traces; Grafana answers only to 127.0.0.1; the notifier accepts only JSON sent to its own address; traces and logs go only to this computer or over https; `.env` readable only by its owner.
- **Why:** fewer images to pin and update; the owner's other programs stay private; the alert matches the requirement (AC-F00-44); an updated project keeps working on an older `.env`.
- **Cost:** none (all free, local only).

### D042: Getting-started walk-through by the owner skipped for F00
- **Status:** accepted (2026-10-10, owner: "it doesn't matter now, let's move forward").
- **Decision:** the manual check TC-F00-92 (someone follows `docs/getting-started.md` on a clean Mac) is not done for F00. Instead: Claude made a fresh copy of the project, installed it and started the screens following the guide's commands; that run found and fixed a real problem (the screens didn't load until the design tokens were built). The automated test TC-F00-93 checks that every command the guide mentions exists.
- **Why:** the owner's time; the main risk (a fresh copy not starting) was checked and fixed.
- **Follow-up:** repeat the walk-through when a second person or a new Mac joins. TC-F00-83 (data after a real Mac restart) stays open until the owner's next restart.

### D043: Libraries chosen while building F00
- **Status:** accepted (2026-10-11, recorded after the F00 documentation review; each was vetted when added).
- **Backend and data:** Fastify (web server), Drizzle ORM with the `pg` driver (database), ioredis (cache), Pino (logs), Zod (input and output checks, shared through packages/contracts), nodemailer (email), the AWS S3 client (files, works with RustFS and Cloudflare R2), livekit-server-sdk (call server), OpenTelemetry (traces and logs, with its http, pg, ioredis and pino instrumentation packages), prom-client (metrics), @sentry/node (optional crash reports), @fastify/cors, @fastify/swagger + @fastify/swagger-ui (API docs, development only), @fastify/type-provider-zod (Zod checks on routes).
- **App screens and desktop:** React 19 with Vite 8 (D039), Tailwind CSS v4 (styles from the design tokens), i18next + react-i18next (translations), Zustand (small app state), Radix UI (switch, tooltip, dropdown menu and dialog since F01 T14: accessible building blocks; MIT, versions pinned at least two weeks old), Lucide (icons), Fontsource (fonts bundled, nothing fetched from Google), Electron with @sentry/electron (optional crash reports).
- **Building and checking:** pnpm workspaces + Turborepo (one repository, tasks in order), Vitest (unit and integration tests), Playwright (desktop and gallery tests, pinned image for screenshots), Storybook (component gallery), axe-core (accessibility), ESLint + Prettier, dependency-cruiser (layer rules), knip (unused code), jscpd (duplication), gitleaks and Semgrep (security, via Docker), osascript (macOS's own tool for the Mac notifications).
- **Why:** free, widely used and maintained, permissive licenses (checked by `pnpm check:licenses`), and each does one job. New libraries still go through `/add-dependency`.
- **Cost:** none.

### D044: Owner's last two hands-on checks deferred for F00
- **Status:** accepted (2026-10-11, owner: "make it pending for later and move to the next phase").
- **Decision:** TC-F00-83 (data survives a real Mac restart) and TC-F00-90 (a Mac notification really appears when a service is down for over a minute, and on recovery) are deferred; F00 can be verified and merged without them. Their behaviour is covered automatically: TC-F00-82 (services stopped and started keep their data) and TC-F00-88 (the notifier receives the "down" and "recovered" calls).
- **Follow-up:** the owner does them when convenient (instructions and the data snapshot are in progress.md); any problem becomes a fix on the next feature branch.

### D045: F01 account and workspace choices
- **Status:** accepted (2026-10-11, owner)
- **Decision:** anyone can sign up (email, Google, Microsoft); people join a company workspace by email invitation or by an invite link that the owner and admins can turn on, off or replace; **any member can invite** (members invite as member only, the owner and admins can also invite admins); two-step sign-in (authenticator codes) comes later with the admin console (F10).
- **Why:** open sign-up matches the vision (individuals and teams); invite links make onboarding quick while staying under the admins' control; letting members invite helps teams grow without waiting for an admin; Google and Microsoft sign-in already offer their own two-step protection, so F01 stays smaller.
- **Cost:** none (Google and Microsoft sign-in are free to set up).

### D046: F01 email links, invitations and member visibility
- **Status:** accepted (2026-10-11, owner)
- **Decision:** ~~links in emails (verify, reset password) open small MeetApp web pages~~ (replaced by D047: codes typed into the app; only the invitation email keeps a small web page); an **email invitation works only for the invited email address**; **every member sees the member list** with names, photos, emails, roles and join dates; ~~a removed person can rejoin through the invite link~~ (replaced by D047: using the join link or code sends a request that the owner or an admin approves, so a removed person can ask again and an admin decides).
- **Why:** the web pages work on any device (even a phone) without waiting for the web app (F10) or `meetapp://` links (F04); a forwarded invitation can't let a stranger in; coworkers can see who's in the workspace, like Teams and Slack; admins keep control by replacing the invite link.
- **Cost:** none.

### D047: F01 follows how Microsoft Teams handles accounts and joining
- **Status:** accepted (2026-10-11, owner: "update according to how Teams actually handles it")
- **Decision:** sign-in asks for the email first, then the password; confirming an email, resetting a password and (optionally) signing in without a password use a **6-digit code sent by email and typed into the app**, as Microsoft accounts do; a workspace's **join link and join code** (like a Teams team code) send a **request to join** that the owner or an admin approves or rejects, as for a private team in Teams; email invitations need no further approval. Replaces parts of D046 (email web pages for verify/reset; rejoining without approval).
- **Why:** people coming from Teams find the same steps; codes work in the desktop app without a web app (F10) or `meetapp://` links (F04); accounts exist only after the email is proven, which removes the risk of someone registering another person's email; approval keeps admins in control of who joins.
- **Sources:** Microsoft support, "Use a link or code to join a team"; Microsoft 365 message MC1437678 (join by code needs owner approval for private teams, rolled out Aug–Sep 2026).
- **Cost:** none.

### D048: How sign-in and workspaces are built (F01)
- **Status:** accepted (2026-10-11, owner approved F01 design.md; proposed, with F01 design.md)
- **Decision:** Better Auth (D020) is used for **identity only**: passwords (scrypt), email codes (emailOTP plugin), Google/Microsoft, sessions, sign out everywhere. **Workspaces, roles, invitations and join requests are our own module** (routes → service → repository) so our rules hold (one owner, any member can invite, approval for join requests) and every query filters by workspace (S2). The desktop app's sign-in token is kept **only in the Electron main process, encrypted with safeStorage** (Keychain), added to API requests as a bearer token and hidden from the page. Google/Microsoft use a **browser hand-off with a secret verifier** (the PKCE idea) that the app collects by polling, so no `meetapp://` link or local web server is needed. Sign-up is our own wrapper so an account exists only after the email code. Sign-in calls are made by the main process (the page never receives a token), and the browser hand-off shows a 4-digit match code the user confirms. **Remaining risk:** a user who is tricked into opening someone else's sign-in link *and* confirms a code without comparing it could sign the attacker's app in; the 60-second start window, the browser cookie and the code make this hard. Revisit with `meetapp://` links in F04. **Session tokens (T3):** Better Auth 1.7 stores session tokens readable, so a small wrapper around its database adapter stores only their SHA-256 fingerprint (AC-33).
- **Why:** Better Auth's organization plugin has different rules (several owners, only admins invite, no join requests) and bypasses our layers; keeping the token out of the page protects it from any script injected into a page.
- **Cost:** none.

### D049: New libraries for F01
- **Status:** accepted (2026-10-11, owner approved F01 design.md; proposed, with F01 design.md); each vetted with `/add-dependency` before it is added.
- **Decision:** `better-auth` (sign-in), `react-router` (screens), `@tanstack/react-query` and `react-hook-form` (already planned in frontend.md), `sharp` (photo resizing and removing location data), `oauth2-mock-server` (dev only: a fake Google/Microsoft for tests), **BullMQ** (background jobs: emails and the daily join-request expiry; already named in overview.md, worker inside the API for now), and a list of the 10,000 most common passwords (offline check).
- **Why:** widely used, maintained, free, permissive licenses; each does one job.
- **Vetted (T1, 2026-10-11):** better-auth 1.7.7 (MIT; design written against 1.6 docs, re-checked in T3), bullmq 6.3.12 (MIT), sharp 0.35.5 (Apache-2.0), react-router 8.4.0 (MIT), @tanstack/react-query 5.104.1 (MIT), react-hook-form 7.89.0 + @hookform/resolvers 5.9.1 (MIT; Zod forms, frontend.md), oauth2-mock-server 9.2.0 (MIT, dev only); common passwords from **@zxcvbn-ts/language-common** 4.1.3 (MIT, its password dictionary, first 10,000 used). All released within the last 2 months. Each is installed in the task that first uses it (unused libraries fail `pnpm check`).
- **License note (T7, 2026-10-11):** sharp itself is Apache-2.0, but its image engine (`@img/sharp-libvips-*`, libvips) is LGPL-3.0-or-later, which the license check blocks by default. Allowed in `tools/license-allowlist.json`: it is an unchanged, separate library file that runs only on the backend server and is never shipped to users; the LGPL only asks to share changes to libvips itself. Owner informed.
- **Cost:** none.
- **Added in T14 (2026-10-12):** `@radix-ui/react-dropdown-menu` 2.1.24 and `@radix-ui/react-dialog` 1.1.23 (MIT, actively maintained, the same family as the switch and tooltip already in use), pinned to exact versions at least two weeks old; used by WorkspaceSwitcher, MemberRow and Dialog.

### D050: Choices made while building F01
- **Date:** 2026-10-13. **Status:** accepted (recorded during `/spec-verify F01`; details in the F01 design's "Built in Tn" notes).
- **Rate limits when Redis is down:** requests are let through and a warning is logged (availability over the limit, which S5 allows only as a short outage). Better Auth's own limiter turned out to be off (it needs IP tracking, which we disable), so wrong passwords are now also limited per network address in our code: 100 per 15 minutes. Every limit is counted *before* the check (and given back when the password was right), so tries sent at the same moment can't slip past it; sign-up code tries use one Redis INCR for the same reason.
- **`MICROSOFT_AUTHORITY`** may be plain http only on 127.0.0.1/localhost and never in production: the desktop tests point Microsoft sign-in at a local fake.
- **Join link and code:** AES-256-GCM with keys from `DATA_ENCRYPTION_KEY` via HKDF and a key version, looked up through two HMAC columns (one for the link, one for the code; migration 0002).
- **Waiting sign-ups** keep the name, email and password *hash* in Redis for at most 30 minutes, until the code is confirmed; the code itself only as a hash.
- **Better Auth's deprecated** `forget-password/email-otp` is replaced by `email-otp/request-password-reset`.
- **CORS** allows PUT, PATCH and DELETE from the app's own origins (the default blocked the app's own calls).
- **Photo upload** sends the file as the request body (no multipart library); the content decides the type.
- **Desktop test runs** start their backend with a key of their own, so attempt counters start fresh each run.
- **Production refuses** the example secrets from `.env.example` (`local_dev…`) for `BETTER_AUTH_SECRET` and `DATA_ENCRYPTION_KEY`.
- **Cost:** none.

### D051: Two F01 items left for later, by the owner
- **Date:** 2026-10-13. **Status:** accepted (owner, during `/spec-verify F01`).
- **Desktop Google/Microsoft hand-off phishing (security review, Medium):** someone could send a person a start link of their own; if that person signs in and presses Continue in the browser, the attacker's app receives the session. Left as it is for now and **must be fixed before anything goes online**. The planned fix: the browser hands the result straight back to the app on the same computer (a loopback address, RFC 8252), or at least the person types the app's code into the page.
- **"Terms" and "Privacy Policy" on Create account** stay plain text, not links as on the approved canvas, until the real documents exist (privacy-legal.md, "Documents needed before launch").
- **Why:** nothing runs online yet (D017), so neither can harm anyone today; both are tracked in docs/progress.md.
- **Cost:** none.

### D052: Full test runs only at the end of a feature
- **Date:** 2026-10-13. **Status:** accepted (owner).
- **Decision:** while a feature's tasks are being built, each task runs only its own tests plus typecheck and lint. The whole suite (unit, integration, desktop windows) and the screenshot checks run once, at `/spec-verify`, before the Pull Request. Tests are still written with each task, and GitHub still checks every push.
- **Why:** in F01 each full run took 15–25 minutes and many runs were made; the owner wants faster development and fewer tokens. A break is still caught before the feature is marked done, at most one feature late.
- **Cost:** none (less time and fewer tokens).
- **Extended 2026-10-15 (owner):** during a feature, focus on finishing tasks. A task writes and runs only the tests it needs to move on (its main logic, plus typecheck and lint). Small UI tests (component tests for looks and states, story checks, screenshots, accessibility scans) are written and run at the end of the feature, at `/spec-verify`, since the screens aren't required for the MVP yet.

### D053: F02 meetings follow Microsoft Teams
- **Date:** 2026-10-14. **Status:** accepted (owner: "same as Microsoft Teams" for the lobby, guests, link expiry and host roles).
- **Decision:** a Teams organization is a MeetApp workspace. Meetings follow Teams' documented behaviour:
  - **Ways in:** Meet now and meeting links; join by link or by meeting ID and passcode.
  - **Lobby:** workspace members skip it by default; external people and guests wait. Guests can't start a meeting alone, and the workspace's owner or admins can switch guests off.
  - **Roles:** organizer, co-organizers (up to 10, named by the organizer, workspace members only), presenters (everyone by default) and attendees.
  - **Lifetimes:** Meet now expires 60 days after creation; link meetings 60 days after the last join or change. A meeting lasts at most 30 hours, and the lobby wait is 15 minutes.
  - **Records:** a meeting's record is visible to its participants.
- **Sources:** Microsoft Learn "Limits and specifications for Microsoft Teams" (meeting expiration, 30 hours), "Roles in Microsoft Teams meetings", "Add co-organizers", "Manage lobby options" (checked 2026-10-14).
- **Why:** the owner wants people coming from Teams to find nothing new, as for accounts (D047).
- **Cost:** none.


### D054: How meetings are built (F02)
- **Date:** 2026-10-14. **Status:** accepted (owner approved F02 design.md, 2026-10-14).
- **Decision:**
  - **The backend decides who gets in; LiveKit enforces it.** Every join goes through our API: link or ID+passcode, lobby, lock, guests, the 100 limit and expiry. Only then does the API issue a one-room LiveKit pass (10 minutes for the first use) whose rights come from the meeting role (`canPublishSources`). Rooms are made only by the backend (`auto_create: false`).
  - **The lobby is polling, not a call connection:** waiting apps ask the API every 2 seconds. People in the lobby never touch the call server and never see who is inside.
  - **A meeting ticket per join** (random, stored only as a fingerprint) authenticates every in-call action, so members and guests use the same rules. Same account twice = two attendances.
  - **Shared state** is set only by the backend: participant attributes (role, group, hand), room metadata (options, lock, end time) and server data messages. Apps trust control messages only from the server. Reactions are the one thing apps send to each other.
  - **LiveKit webhooks** fill the meeting record (joins, leaves, end) and refuse reused passes. A cleanup job every minute repairs anything a lost webhook missed.
  - **Link and passcode** are stored encrypted, with HMAC columns for lookups (as D050).
- **Why:** a changed or hacked app can't skip the rules (S1, S4). Polling for the lobby keeps it simple and works without a second real-time channel. Server-only state means one source of truth.
- **Cost:** none.

### D055: New libraries for F02
- **Date:** 2026-10-14. **Status:** accepted (owner approved F02 design.md, 2026-10-14); each is vetted with `/add-dependency` before it's added.
- **Decision:**
  - `livekit-client`: the calling engine in the app;
  - `@livekit/components-react`: its React hooks only, already named in frontend.md, with all visuals from our own components;
  - the `livekit/livekit-cli` Docker image (pinned): simulated participants for the 100-person load test, development only.
- **Why:** they come from the makers of the call server we use (D004), are free and Apache-2.0, and are widely used.
- **Cost:** none.
- **Vetted (T1, 2026-10-14):** livekit-client 2.22.3 (Apache-2.0; the newer 2.22.4 is under two weeks old), @livekit/components-react 2.9.24 (Apache-2.0), livekit/livekit-cli image v2.18.8 (Apache-2.0, 22 Sep 2026, pinned by digest when added in T18). The backend's livekit-server-sdk (2.19.1) is already in use since F00. Each is installed in the task that first uses it.
- **Built (T14, T18):** only `livekit-client` 2.22.3 was added to the app; `@livekit/components-react` was **not** added, because our own hooks in `apps/web/src/features/meetings/call` cover what the meeting screen needs. The `livekit/livekit-cli` image is pinned by digest in `infra/load/docker-compose.load.yml`.

### D056: How smooth and how light a big meeting must be (F02 load tests)
- **Date:** 2026-10-15. **Status:** accepted (owner: "handle this as MS Teams is handling this").
- **Decision:**
  - **Smoothness:** like Teams, each video is sent at the size and speed its tile needs; small gallery tiles get the small, 15-frames-a-second version. A tile counts as smooth when it shows at least 90% of the frames it receives (measured 5 seconds after a page appears). The load test also records the frames received, so a slow sender and a slow app are told apart.
  - **Memory:** the desktop app stays under **700 MB** in a 25-person video meeting (was 600 MB). Teams uses about 800 MB to 1 GB in such a meeting.
- **Measured (2026-10-15, owner's MacBook):** 25-person meeting 470–650 MB over 5 minutes; 100-person meeting: tiles 14.5–15 frames a second from 15 received, sound delay 63 ms, joins 1.2 s (95th percentile).
- **Measured again (2026-10-20, F02's final runs, Mac busy with VS Code, Teams, Firefox and Docker):** sound delay 70 ms, joins 1.9 s (95th percentile), 25-person meeting at most 598 MB: met. Smoothness: the worst tile showed 73% (page 1) and 63% (page 2) of the frames it received: **not met** on the busy Mac. The owner chose not to re-run it on an idle Mac and accepted the earlier idle-Mac result (2026-10-20); to re-check before going online.
- **Why:** the old numbers expected more than the senders send (15) and less memory than comparable apps use. Memory is the person's own computer while a meeting is open: nothing is stored on a server and nothing costs money.
- **Cost:** none.

### D057: Meeting chat follows Microsoft Teams (F03)
- **Date:** 2026-10-20. **Status:** accepted (owner: "we will follow how microsoft teams is handling this").
- **Decision:** the meeting chat is one shared conversation for everyone in the meeting: **no private messages inside it** (in Teams, private one-to-one chat is the separate Chat tab; for us a "later" item). **Guests** can chat but can't share files. Files up to **25 MB**. People can edit and delete their own messages; the organizer and co-organizers can delete anyone's. The organizer or a co-organizer sets meeting chat to On, In-meeting only, or Off.
- **Added (owner, 2026-10-20):** as in Teams: emoji picker, reactions, replies with a quote, rich text with code blocks, pinned messages (organizer and co-organizers, up to 3), polls (organizer, co-organizers, presenters create; everyone votes), GIFs from an outside GIF service (family-safe, admins can turn it off) and a built-in sticker set. F03 grows from small to medium.
- **Why:** people coming from Teams find nothing new; fewer ways for unknown people to upload files; less storage.
- **Cost:** none (files use the existing storage).

### D058: New libraries for F03 (chat)
- **Date:** 2026-10-20. **Status:** accepted (owner approved the F03 design, 2026-10-20; each library vetted in F03 T1 with `/add-dependency`).
- **Decision:** TipTap (rich text editor on ProseMirror, MIT), Frimousse (emoji picker, MIT), file-type (finds a file's real type from its bytes, MIT), `@fastify/multipart` (file uploads, MIT), and emojibase-data (the emoji list, MIT), bundled so the picker never downloads it from a CDN.
- **Vetted (T1, 2026-10-20), versions at least two weeks old:** `@tiptap/react`, `@tiptap/starter-kit`, `@tiptap/pm` and the underline, link and placeholder extensions 3.31.4 (MIT, 6 maintainers, monthly releases); `frimousse` 0.4.0 (MIT, Liveblocks, React 18/19, about 300 KB); `emojibase-data` 17.0.0 (MIT; only the needed languages are copied into the app); `file-type` 22.1.1 (MIT, needs Node 22+, we run 24; 4 small dependencies); `@fastify/multipart` 10.1.2 (MIT, Fastify team, Fastify 5). Each is installed in the task that first uses it.
- **Changed in T6:** `@fastify/multipart` is not used: uploads send the file itself as the body, as the F01 photo upload does. Downloads go through our backend with a signed 5-minute link (storage links can't carry the `nosniff` header), so no link-signing library is needed.
- **Why:** a safe, Teams-like message box with formatting and code; a small emoji picker we can style; file checks that don't trust the file name.
- **Cost:** none.

### D059: GIF service for meeting chat
- **Date:** 2026-10-20. **Status:** accepted (owner, 2026-10-20: KLIPY; GIFs load straight from KLIPY, as Teams does with GIPHY; old .doc/.xls/.ppt files not accepted in chat).
- **Decision (as built, see the T1 change below):** KLIPY's free API, called by each person's own app with a family-safe filter and only a random per-meeting id; GIF images load from KLIPY's image servers; nothing about GIFs is stored on our server. Our backend only hands the app the key and the id, and an admin can turn GIFs off. GIPHY was the first fallback idea and is not built. Tenor's API closed on 30 June 2026.
- **Changed in F03 T1 (2026-10-20, owner: "whatever is free… we will not store anything on our server… it will load on users' internet"):** KLIPY's integration rules require searches and GIF loads to come from the person's own app, not through partner servers, and forbid storing or re-hosting GIFs. So each app searches KLIPY directly with a per-meeting random `customer_id` and the family-safe filter; our backend only hands out the key and that id, and checks that sent GIFs point to `static.klipy.com`. Ads are optional in KLIPY and we never ask for them. Free; a production key is requested from KLIPY before going online.
- **Why:** free; used by WhatsApp and Discord since Tenor closed; our backend keeps the key secret and hides who is searching.
- **Cost:** none (free terms confirmed in T1).

### D060: How chat is built (F03)
- **Date:** 2026-10-20. **Status:** accepted (owner approved the F03 design, 2026-10-20).
- **Decision:** one chat per meeting; the backend checks and saves every action, then LiveKit delivers server-only events on topic `meetapp.chat`; messages are a strict JSON document drawn by our own renderer (never HTML); files are checked by content, cleaned and kept in private storage with 5-minute links; spell check is Electron's built-in one with bundled dictionaries.
- **Why:** the app can't skip the rules, nothing typed can run as code, and no new server is needed.
- **Cost:** none.

### D061: Chat looks and reacts like Teams (F03)
- **Date:** 2026-10-20. **Status:** accepted (owner asked for it after trying the chat).
- **Decision:** one reaction per person per message (a different emoji replaces it; the same one removes it); messages of only 1–3 emoji show larger without a bubble; a person's messages within the same minute are grouped as connected bubbles under one name and time. Replaces the earlier "up to 20 reactions per person" and "messages are not grouped".
- **Why:** the owner wants the chat to behave as in Microsoft Teams, which people already know.
- **Cost:** none.

### D062: MeetApp is a complete Teams-style app, not only a meeting app
- **Date:** 2026-10-21. **Status:** accepted (owner: "this is not just a meeting app … it's a complete app like MS Teams … we should do [it] right now").
- **Decision:** add **F14 Chats** (one-to-one and group chats that stay, contacts for personal accounts and colleagues in organizations, meeting chats in the same list) and **F15 Calls from chat** (audio and video calls from any chat, ringing, missed calls), built right after F03 and before F04. They reuse F03's chat building blocks and F02's calling. When unsure how something works, follow Teams.
- **Why:** the owner wants people to use MeetApp every day like Teams, not only for scheduled meetings.
- **Cost:** none now (same free tools and call server); more work in Phase 1.

### D063: Typing an exact email in "New chat" shows whether it uses MeetApp (F14)
- **Date:** 2026-10-21. **Status:** accepted (owner approved the F14 requirements, 2026-10-21).
- **Decision:** as in Teams, a person who types an exact email in New chat sees whether it has a MeetApp account, so they can chat or invite. Only exact emails (no lists, no partial matches), at most 30 lookups a minute per person.
- **Why:** chatting with people outside the workspace needs it, and Teams does the same. F01 hides it at sign-in (AC-F01-02, 13), where it would help someone guess passwords; here the lookup is signed in, limited and logged.
- **Cost:** none.

### D064: A live line (WebSocket) for chats outside calls (F14)
- **Date:** 2026-10-21. **Status:** accepted (owner approved the F14 design, 2026-10-21).
- **Decision:** while the app is open it keeps one WebSocket to the backend (`@fastify/websocket`, Fastify team, MIT; vetted with `/add-dependency` in F14 T1). It carries new messages, edits, reactions, "is typing", "Seen", status and chat-list changes. Servers share news through Redis publish/subscribe (ioredis, already used), so it works with several API servers. Everything that changes data still goes through normal requests with their checks; the line only delivers.
- **Vetted (F14 T1, 2026-10-21):** `@fastify/websocket` 11.3.1 (18 September 2026, at least two weeks old; 11.3.4 was too new), MIT, Fastify team (3 maintainers), regular releases, about 100 KB, depends only on `ws` 8, `duplexify` and `fastify-plugin`; licenses check passes; no new audit findings. Installed in T9, the task that first uses it.
- **Why:** F03's chat news travels through the call server, which exists only during a call. Teams-style chats need instant delivery any time. Polling every few seconds would be slow and heavy for 100+ people.
- **Cost:** none (inside the existing backend and Redis).
- **Alternatives:** Server-Sent Events (one direction only; typing and activity would need extra requests); a separate realtime service (more to run, not needed at our size).

### D065: One conversation model for direct, group and meeting chats (F14)
- **Date:** 2026-10-21. **Status:** accepted (owner approved the F14 design, 2026-10-21).
- **Decision:** a `conversations` table (kinds: direct, group, meeting); F03's chat tables gain `conversation_id`, filled for existing meeting chats by a re-runnable step, so messages, reactions, pins, polls and files work the same in every chat. Meeting chats keep F03's rules and their call-server delivery during calls.
- **Why:** Teams treats meeting chats as chats in the same list; one model means one set of checks and one set of tests.
- **Cost:** none; a careful two-step migration (no column dropped in F14).

### D066: Chat rows name the person by account outside calls (F14)
- **Date:** 2026-10-21. **Status:** accepted (technical gap found while building F14 T8; within the approved D065 design).
- **Decision:** F03's chat tables named who sent, reacted, pinned, created a poll, voted, uploaded or deleted by their join of a call. One-to-one and group chats have no call, so migration `0007_chats_people` adds the account next to it (`user_id` on reactions; `deleted_by_user_id`, `uploader_user_id`, `pinned_by_user_id`, `creator_user_id`, `voter_user_id`), lets a reaction have no join, keeps "sent once" per account for chat messages, and adds `mentioned_user_ids` (mentions) and `conversation_members.left_at` (what left people may read). Add-only; meeting chats keep using joins. In code, F03's rules take a "seat" (`chat-seat.ts`): a call's join or a chat's account, with its own rights check, reading window and news delivery.
- **Why:** the same message, reaction and reply rules for every chat (D065) without copying F03's code.
- **Cost:** none.

### D067: @mention libraries for the message box (F14)
- **Date:** 2026-10-26. **Status:** accepted (needed for AC-F14-22 within the approved design; recorded at the F14 verification, which found it missing).
- **Decision:** the message box's @mentions use `@tiptap/extension-mention` and `@tiptap/suggestion` (same Tiptap version as the editor F03 already uses, D058) and `@floating-ui/dom` to place the name list next to the cursor. Added to `packages/ui` in F14 T16.
- **Vetted:** all MIT; Tiptap libraries come from the same team and release as the editor already in use; `@floating-ui/dom` is the widely used positioning library (Floating UI team), small and with no dependencies besides its own core; licenses check passes; no audit findings.
- **Why:** Teams-style @mentions inside the rich text editor; writing our own suggestion popup and positioning would be more code to keep accessible and correct.
- **Cost:** none.
- **Alternatives:** a hand-written popup (more code, keyboard and screen-reader work); a different editor (would redo F03's composer).

### D068: Status after closing the app (F14)
- **Date:** 2026-10-27. **Status:** accepted (owner, 2026-10-27: "show away as Teams does").
- **Decision:** when someone closes MeetApp (or their connection drops), colleagues see **Away** for a short wait (30 seconds), then **Offline**. The same rule applies to a normal close and a dropped connection, so a quick reconnect never shows Offline.
- **Why:** the owner wants status to behave like Microsoft Teams, which shows Away before Offline.
- **Cost:** none (already how F14 works).

### D069: F14's second verification waits; F15 starts on top of F14 (process)
- **Date:** 2026-10-27. **Status:** accepted (owner, 2026-10-27: busy with calls and screen sharing; "keep its testing for later").
- **Decision:** F14's second verification (T-fix-9: full suite, desktop tests, screenshots) runs later, at a time the owner chooses, together with F15's. F15 is built on branch `feat/F15-calls`, started from `feat/F14-chats` (F15 needs F14's chats). F14 stays "in progress" until its verification passes; F14's Pull Request is opened first, F15's after it.
- **Why:** the full check opens app windows and keeps the Mac busy for a long time, which would disturb the owner's work; documents and per-task tests don't.
- **Cost:** none. Risk: a problem only the full check finds is found later; both features are checked before either is merged.

### D070: One status "In a call" for meetings and chat calls (F14, F15)
- **Date:** 2026-10-27. **Status:** accepted (owner approved the F15 requirements, 2026-10-27).
- **Decision:** the status shown while someone is in any call (a meeting or a call from a chat) is **In a call**, replacing F14's "In a meeting" (F14 AC-26 points here). It changes back within 30 seconds of leaving; D068 still applies when the app closes.
- **Why:** Teams shows "In a call" for both; one status is simpler to understand.
- **Cost:** none.

### D071: Calls from chats follow Teams (F15)
- **Date:** 2026-10-27. **Status:** accepted (owner approved the F15 requirements, 2026-10-27).
- **Decision:** a call rings for 30 seconds; groups with more than 20 members don't ring (members join from the chat); a chat call holds at most 20 people and lasts at most 30 hours; everyone in a chat call is equal (no organizer controls); a one-to-one call ends when either person leaves; being called during another call can be accepted, leaving the other call (no hold); a declined or unanswered call shows as a missed call.
- **Why:** the owner's standing instruction: match Microsoft Teams when unsure.
- **Cost:** none (same call server, D017).
- **Alternatives:** larger chat calls (meetings already cover up to 100, F02); hold and call waiting (more work, rarely needed now).

### D072: A call belongs to a meeting or a chat (F15)
- **Date:** 2026-10-27. **Status:** accepted (owner approved the F15 design, 2026-10-27).
- **Decision:** `calls` and `call_attendances` get an optional `conversation_id`, and `meeting_id` becomes optional; a check makes each call belong to exactly one. Chat calls reuse F02's joining, call-server passes, webhooks, leaving and 30-hour end; a partial unique index allows one running call per chat. Organizer-only routes refuse chat calls.
- **Why:** the same proven call code for meetings and chats (as D065 did for chat messages), no fake "hidden meetings".
- **Cost:** none; add-only migration.
- **Alternatives:** a hidden meeting row per chat call (needs fake links and passcodes, confusing records); separate call tables (duplicated code).

### D073: Background blur and pictures with LiveKit's track processors (F15)
- **Date:** 2026-10-27. **Status:** accepted (owner approved the F15 design, 2026-10-27).
- **Decision:** `@livekit/track-processors` (LiveKit, Apache-2.0) applies blur or a picture to the person's own camera on their computer. Its model and engine files are copied into the app (`assetPaths`) so nothing is downloaded from the internet and the desktop security policy needs no new address. 8 background pictures ship with the app; they were drawn for MeetApp, so no outside licence applies (`apps/web/public/backgrounds/LICENSES.md`). The tool's model files (MediaPipe, Apache-2.0) are listed there too.
- **Vetted (F15 T1, 2026-10-27):** `@livekit/track-processors` 0.8.2 (12 October 2026, at least two weeks old), Apache-2.0, LiveKit team, regular releases, about 440 KB; its one dependency `@mediapipe/tasks-vision` 0.10.14 (Google, Apache-2.0, about 20 MB, mostly the detection engine that ships with the app). Licence check passes; no new audit findings (17 earlier ones remain, 2 high in `undici` and `zod`, for a later `/deps-update`).
- **Why:** made by the call server's team and built for `livekit-client`, which we already use; runs on the device, free.
- **Cost:** none.
- **Built (F15 T18, 2026-10-27):** the engine files are copied from the installed package at build time (`vite.config.ts`), the model (Apache-2.0) is in `apps/web/public/backgrounds/`, and the 8 pictures were drawn for MeetApp (no outside rights; `public/backgrounds/LICENSES.md`). The desktop security policy now allows the app's own WebAssembly (`'wasm-unsafe-eval'`; JavaScript `eval` stays blocked), approved by the owner on 2026-10-27.
- **Alternatives:** our own model and drawing code (much more work); a cloud service (costs money, sends video away).

### D074: Ringtones generated by the app (F15)
- **Date:** 2026-10-27. **Status:** accepted (owner approved the F15 design, 2026-10-27).
- **Decision:** the 5 ringtones are short tone patterns made with the browser's Web Audio API, not sound files.
- **Why:** no licensing questions, tiny, the same on every computer, volume easy to control.
- **Cost:** none.
- **Alternatives:** licensed or free sound files (licence checks, larger app).

### D075: Rings go to "ring targets"; calls can move between devices (F15, ready for F11)
- **Date:** 2026-10-27. **Status:** accepted (owner, 2026-10-27: "make sure … we will not be changing the core when we build the mobile app").
- **Decision:** the backend owns ringing (record, 30-second clock, accept/decline, missed notes) and sends rings through "ring targets": today the live line to open desktop windows; F11 adds phone push notifications behind the same interface. Each device in a call is its own seat; **Transfer to this device** connects the new seat first, then removes the old one, and is built and tested desktop-to-desktop in F15.
- **Why:** Teams rings every device and moves calls between them; building the core this way now means the mobile app only adds a delivery route and a button.
- **Cost:** none now; phone push uses Apple's and Google's free notification services (checked in F11).

### D076: Seats per person and what counts toward the call limit (F15)
- **Date:** 2026-10-29. **Status:** accepted (found in F15's first verification; security review).
- **Decision:** one person may have at most 3 seats in one chat call (two devices, plus one while moving the call; a 4th gets 409 `CALL_DEVICES`; a transfer replaces a seat and is always allowed). Starts, joins, accepts and transfers each count 1 toward the 10-a-minute call limit, as each person rung by Add people does.
- **Why:** a person's own extra seats don't count toward the 20 people, so without a cap one member could fill the call server's places with copies of themselves.
- **Alternatives:** 2 seats (blocks moving the call from a second device); no cap (the flooding above).


### D077: F14 + F15 merged with the GitHub desktop check red (owner, 2026-11-02)
- **Date:** 2026-11-02. **Status:** accepted (owner: "Merge as is").
- **Decision:** PR #21 is merged even though the GitHub "Desktop app tests" check is red. The verification ran in full on the owner's Mac and passed. On GitHub, 100 of 112 desktop tests pass, and each run 5–9 others time out on short waits; a different set fails each run. The backgrounds desktop test skips itself where backgrounds aren't available (GitHub has no graphics); the owner chose this.
- **Why:** GitHub's free Linux computers are slower than the Mac. The Linux-only bugs found (share list missing the screen, sign-in key kept only in memory, sign-up limit, end-of-call timing) are fixed. What's left is timing, not broken features.
- **Follow-up:** make the slow desktop tests wait smarter, one by one, until the GitHub check is green again (before F04's PR).
- **Alternatives:** retry a failed desktop test once on GitHub; keep fixing before merging (several more 45-minute rounds).

### D078: Ring window, missed-call notifications and mini call window are their own feature, F16 (owner, 2026-10-29)
- **Date:** 2026-11-02 (agreed 2026-10-29). **Status:** accepted.
- **Decision:** the incoming-call window above other apps, Mac notifications for missed calls and the mini call window move from F04 into a small feature, F16, built right after F15 and before F04. Ringing on a fully closed app stays in F04.
- **Why:** the owner wants calls to work as in Teams as soon as calls exist. Waiting for all of F04 would leave missed calls for weeks.
- **Alternatives:** keep it in F04 (later); do it as fix tasks of F15 (too big for fixes, needs its own ACs and security check).

### D079: Ring and mini call windows are small windows driven by the main window (F16)
- **Date:** 2026-11-02. **Status:** accepted (owner, 2026-11-02).
- **Decision:** the desktop main process opens small always-on-top windows (`call-window.html`). They show only a state the main MeetApp window reports, and they send button presses back to it. They have their own preload (`meetappCallWindow` only) and their own session with every permission refused, no network access and no sign-in. The mini window's live video arrives as small JPEG pictures (320×180, about 15 a second) over a MessagePort from the main window.
- **Why:** one place keeps the call, the ringtone and the sign-in, so every rule from F02 and F15 applies unchanged. The small windows stay tiny and safe.
- **Notes (2026-11-02):** in development only, the small page's policy also allows the dev server's live reload (its script nonce, inline styles, its `ws://` address), as the main window's does. The desktop app depends on `@meetapp/contracts` for these shapes, types only, so nothing is added to its bundles.
- **Note (T-fix-1, 2026-11-02):** the main window runs with `backgroundThrottling: false`, or the computer slows it while it is behind other apps and the mini window's video and state freeze. Since T-fix-10 only while that window has a call; otherwise it is slowed as usual (battery and CPU).
- **Alternatives:** have the small windows join the call themselves (needs a sign-in in each window, and a second connection to the call server); show only a picture (the owner chose live video).

### D080: Missed-call notifications need a signed app (F16)
- **Date:** 2026-11-02. **Status:** accepted (owner, 2026-11-02).
- **Decision:** missed-call notifications use Electron's `Notification`. Since Electron 42 (macOS UNNotification), macOS shows them only for a code-signed app. T1 checks whether ad-hoc signing in development is enough. If not, the notification can be seen only after real signing (Apple Developer, $99 a year, F04), and until then the app behaves as AC-F16-13 says.
- **Why:** that is how Mac notifications work. Other routes, such as AppleScript or a helper app, would also need signing or would be less safe.
- **T1 result (2026-11-02):** on the owner's Mac (macOS 26), Electron 44.10.1 refuses the notification as "not allowed" (UNErrorDomain error 1), both as shipped (ad hoc, linker-signed) and as a fully ad-hoc-signed copy with its own bundle id (`com.meetapp.dev`) and alert style. The app never appears in System Settings → Notifications. So development builds can't show it. F16 builds and unit-tests the notification code, and the hand check TC-F16-28 waits for real signing (F04).
- **Alternatives:** buy the Apple Developer account now (cost); show missed calls only inside the app until F04.

### D081: A caller hanging up counts as a missed call for the notification (F16)
- **Date:** 2026-11-02. **Status:** accepted (owner, 2026-11-02).
- **Decision:** when the caller hangs up before anyone answers, the person gets the missed-call Mac notification (AC-F16-12 changed). Only calls without a "Missed call" note, such as removal from a call, give none.
- **Why:** it is the most common missed call; Teams notifies for it; AC-F16-10 already keyed on the "Missed call" note (AC-F15-09). The second verification found the code skipped it.
- **Alternatives:** keep the old wording (no notification when the caller hangs up).

### D082: F16 merged with the GitHub desktop check red (owner, 2026-11-03)
- **Date:** 2026-11-03. **Status:** accepted (owner chose "merge as is").
- **Decision:** PR #23 (F16) is merged although the GitHub "Desktop app tests" check failed: 106 passed, 12 failed. Six were F16 window tests and six were older ones (D077 timing, and TC-F15-56 and TC-F02-107, which also fail on `main`). The whole verification passed on the owner's Mac (verification.md, round 3).
- **Why:** F16 depends on which window is in front. GitHub runs the tests on a Linux virtual screen with no window manager, so focus and always-on-top probably can't work there. The full logs could not be read without the owner's GitHub sign-in.
- **Follow-up (before F04's PR):** add a small window manager to the CI desktop job (or skip only the focus-dependent F16 checks on Linux, with a reason), read the full logs, fix TC-F15-56 and TC-F02-107, and get the desktop check green.

### D083: F04 Desktop app product choices (owner, 2026-11-02 and 2026-11-03)
- **Date:** 2026-11-03. **Status:** accepted (requirements approved by the owner).
- **Decision:** unsigned for now, ready to sign later. Closing the window keeps MeetApp in the menu bar or tray; Quit stops it. It starts at login, hidden, with a switch to turn that off. Notifications follow Teams (messages with a preview, mentions, lobby with Admit) as MeetApp's own corner cards while the app is unsigned; the Mac's notification centre becomes a choice once it is signed. Missed calls keep F16's Mac notification, which shows nothing until signing (D080). People can set their status by hand (Available, Busy, Do not disturb, Be right back, Appear away, for a chosen time). Do not disturb silences F04's notifications, but calls still ring.
- **Why:** Teams parity at no cost (D017). Corner cards work without paid signing.
- **Alternatives:** wait for signing and use only the Mac's notifications; keep the status automatic until later.

### D084: electron-builder for installers, electron-updater (switched off) for updates (F04)
- **Date:** 2026-11-03. **Status:** accepted (F04 design approved by the owner, 2026-11-03).
- **Decision:** installers come from electron-builder: a Mac `dmg` (universal) and a Windows `nsis` installer, unsigned (`identity: null`) until certificates exist. They register the `meetapp://` link scheme. Updates use electron-updater with GitHub Releases, switched off by a build setting.
- **Why:** both are free, widely used and maintained, and they work together; signing and updates turn on with settings only (AC-F04-03, 50).
- **Alternatives:** Electron Forge (also good, but its update path is Squirrel, which needs a server for Mac); building by hand.

### D085: Closing hides the window; notifications are MeetApp corner cards (F04)
- **Date:** 2026-11-03. **Status:** accepted (F04 design approved by the owner, 2026-11-03).
- **Decision:** closing the last window hides it (its page keeps the live line, F16 and notices running), and the menu-bar or tray icon stays. Message, mention and lobby notifications are a third small-window kind in F16's controller, with the same S17 lock-down, stacked with the ring windows.
- **Why:** this works without signing (D080), reuses tested code, and is how Teams keeps running.
- **Alternatives:** keep a hidden extra window only for the live line (more code, double connections); OS notifications (need signing).

### D087: "MeetApp" is a working name (owner, 2026-11-03)
- **Date:** 2026-11-03. **Status:** accepted.
- **Decision:** "MeetApp" is temporary. The final name will be chosen later. Until then, code and installers use MeetApp, but the name, app id, link scheme and icons are kept in one place, so renaming is a small change.
- **Why:** the owner hasn't settled the brand yet.

### D086: Reading the system's Focus / Do not disturb (F04 T1 spike)
- **Date:** 2026-11-04. **Status:** accepted (owner chose A, 2026-11-04).
- **Decision:** option A. AC-F04-37 is deferred until the app is signed; MeetApp's own Do not disturb (AC-22) silences cards. No helper is added and there is no `system-quiet.ts`.
- **Spike result:**
  - **Mac:** macOS 13+ has only one supported way, Apple's Focus Status API (`INFocusStatusCenter`). It needs a paid Apple developer certificate, a special permission and a provisioning profile, so an unsigned MeetApp can't use it. `macos-notification-state` (MIT, last release 2023) reads the old Do Not Disturb setting only up to macOS 12. `macos-focus-mode` needs a Shortcut the person installs by hand and runs shell commands. Both were rejected.
  - **Windows:** `windows-notification-state` (MIT, last release 2022, native) calls `SHQueryUserNotificationState`. It reliably sees full-screen apps and presentations, but not reliably the normal Focus assist / Do not disturb switch. It would also need native builds for x64 and arm64.
- **Options for the owner:** (A) drop AC-37 for now: MeetApp's own Do not disturb (AC-22) silences cards, and once the app is signed, the Mac's notification centre respects Focus by itself. (B) keep AC-37 on Windows only, for full-screen and presentation quiet, using the native helper.
- **Login start on macOS 13+:** `wasOpenedAtLogin` and `args` are not dependable with the new login items, so the design's 60-second fallback is used. The real check is TC-F04-82, by hand, at T19.

### D088: Browsing during a call becomes its own feature, F17 (owner, 2026-11-04)
- **Date:** 2026-11-04. **Status:** accepted (owner: "follow how Teams handles this", then "you know better, do the stuff").
- **Decision:** Teams keeps a call running while the person opens other screens, in a small call view inside the app. A meeting link clicked during a call then shows that meeting's pre-join, and Join leaves the current call. MeetApp's call lives on its own screen today, so this needs the call to keep running above every screen. That is a new feature, F17 Browse during a call, built right after F04. Built by F17 (D091, 2026-11-14): a signed-in person's link during a call opens that meeting's pre-join at once, the call keeps running in the small call view, and Join leaves it. Guests still wait until Join a meeting opens.
- **Why:** it touches calls, meetings and chats, and is about the size of F16. Inside F04 it would delay the desktop app; on its own it gets proper requirements and Teams-style screens.
- **Alternatives:** build it inside F04 now (bigger F04, later PR); leave a link during a call doing nothing (worse than waiting).

### D089: Mac builds are signed ad hoc, and installers use the packaged backend address (F04 T19)
- **Date:** 2026-11-06. **Status:** accepted (found in the owner's hand checks; owner: "it's not an issue" about the keychain prompt).
- **Decision:** without a certificate, the Mac build gets an ad-hoc signature (`mac.identity: "-"`, made on the building Mac, no Apple account, no cost) under `app.meetapp.desktop`, with entitlements for the camera and microphone (`build-resources/entitlements.mac.plist`). `pnpm desktop:dist` (`scripts/dist.ts`) builds the screens with the packaged backend address (`DEFAULT_API_URL`, `http://127.0.0.1:3000`), never the developer's `.env` address. This refines D084's "unsigned (`identity: null`)".
- **Why:** with no signature macOS couldn't keep the microphone answer and asked again and again; under the hardened runtime the camera and microphone need entitlements or macOS refuses them. The screens of the first installer called the developer's port while the app's core called 3000, so nothing loaded.
- **Cost accepted:** each newly built copy makes macOS ask once for the "MeetApp Safe Storage" keychain key; it ends with real signing (D083).

### D090: F04's Windows hand checks are waived; the nightly Windows job stands in (owner, 2026-11-10)
- **Date:** 2026-11-10. **Status:** accepted (owner: "skip windows").
- **Decision:** F04 is verified without the T19 hand checks on a Windows PC (installer, tray, notification area words, start at login, link from a browser). The nightly Windows job (`nightly-windows.yml`) builds the installer, unsigned and with a throwaway certificate, and runs the `@windows` desktop tests on a real Windows runner. The hand checks are done when a Windows PC is available, before the first public Windows release.
- **Why:** the owner has no Windows PC; free first (D017) rules out a paid Windows machine. The nightly job covers the build and the window behaviour that doesn't need a person.
- **Risk accepted:** Windows-only look and feel (tray menu, SmartScreen warning, start-up after a real log-in) isn't seen by a person until then.

### D091: During a call the call screen stays mounted in a call host above the screens (F17)
- **Date:** 2026-11-13. **Status:** accepted (owner approved the F17 design, 2026-11-14).
- **Decision:** a call host in the signed-in app keeps the lobby, meeting or chat-call screen mounted for as long as the person is in a call. On another screen it is hidden (not removed) and a small call view shows instead; the call routes only choose "full". The small view reads the call and its buttons from the existing `useCallScreen` store (F16).
- **Why:** the call screen holds the LiveKit room and all its state (panels, layout, chat). Keeping it mounted keeps all of it with little change; moving the room into a separate store would mean rewriting much of the 3,400-line call screen. Downside: the hidden screen still runs its timers and its own listeners while browsing (small; videos not shown are not downloaded).
- **Also (verify, 2026-11-16):** `features/call-corner` is the one small store the app frames and sign-out read (the small view is up; how to tell "in a call" and leave, registered by the host), so they need not depend on the calls; the hidden call is `inert`. The leave-first dialog and the side menu beside the call (`CallNavRail`) are app-level pieces made of existing design-system parts (Dialog, Button, NavRail, which have stories), so they have no stories of their own, as no app-level piece has.
- **Alternatives:** move the room and its state into an app-wide store (bigger change, more risk); keep the call on its own screen (what F17 replaces).

### D092: Faster feature checks: the full desktop run moves to GitHub (owner, 2026-11-20)
- **Date:** 2026-11-20. **Status:** accepted (owner: "Yes, go faster"). **Changes D052.**
- **Decision:** at `/spec-verify` the Mac runs the quick tests (unit, integration), the checks, the screenshots and **only the new feature's own desktop window tests**. The full desktop run happens on GitHub (the Desktop app tests check) on the Pull Request. Flaky tests are fixed once instead of rerun. One review round per feature (no second re-check round unless a Critical/High was found). Features are built back to back.
- **Why:** the full desktop run took about 2 hours on the Mac, needed the owner away, and often failed on timing only; the project felt slow.
- **Cost:** none (GitHub's free minutes for this public repo).

### D093: Scheduled meetings' link lifetime (F13)
- **Date:** 2026-11-20. **Status:** accepted (owner approved F13 requirements).
- **Decision:** a scheduled meeting's link, ID and passcode stop working 60 days after its last occurrence ends; a repeating meeting with no end date keeps working while it repeats. Meet now and link meetings keep F02's rules (AC-F02-04).
- **Why:** as in Teams; a weekly meeting nobody joined for two months must still work next week.
- **Cost:** none.

### D094: Libraries for repeat rules and calendar files (F13)
- **Date:** 2026-11-20. **Status:** accepted (owner approved F13 design).
- **Decision:** `rrule-temporal` expands repeat rules (RFC 5545) in the meeting's time zone (chosen at T2 instead of `rrule`, whose last release was in 2023 and whose time-zone handling is weak; MIT, maintained, its time library bundled, no install scripts); `ical-generator` builds the .ics files attached to invite, update and cancel emails. Both are vetted with `add-dependency` at the first task that uses them.
- **Why:** both are the standard, widely used JavaScript libraries for this; writing date rules and the calendar format by hand is easy to get wrong.
- **Cost:** none (free, open source).

### D095: How scheduled meetings are stored (F13)
- **Date:** 2026-11-20. **Status:** accepted (owner approved F13 design).
- **Decision:** a scheduled meeting is an F02 meeting (`kind: scheduled`) plus a schedule row; a repeat is one rule, expanded when the calendar is read (at most 1 year ahead), with single-occurrence changes stored separately. Invitees are their own table; external emails are encrypted.
- **Why:** reuses all of F02 (link, lobby, roles, call); one rule matches the calendar standard and the .ics file, and a series without an end date needs no endless rows.
- **Cost:** none.

### D096: Meeting chat before the meeting is a follow-up to F13 (owner, 2026-11-20)
- **Date:** 2026-11-20. **Status:** accepted (owner: "Later, own step").
- **Decision:** F13 keeps F03's meeting chat rules (the chat opens for people who joined the meeting). Letting invited members read and write in a scheduled meeting's chat before it starts, as in Teams, becomes its own small feature right after F13.
- **Why:** it changes the F03/F14 chat access rules (today built on joins), about 1–2 days; F13 finishes sooner without it.
- **Cost:** none.
### D097: F13's second check waits; F18 starts on top of F13 (process)
- **Date:** 2026-12-08. **Status:** accepted (owner: "test later", working at the Mac).
- **Decision:** F13's second verification runs later, when the owner chooses (Mac on power, lid open, away from it). F18 is built on branch `feat/F18-meeting-chat`, started from `feat/F13-scheduling` (F18 needs F13's scheduled meetings). F13 stays "in progress" until its check passes; F13's Pull Request is opened first, F18's after it. Same as D069.
- **Why:** the full check opens app windows and keeps the Mac busy for about an hour; documents and per-task tests don't disturb the owner.
- **Cost:** none. Risk: a problem only the full check finds is found later; F13 is checked before F18 is merged.
- **Scope note:** D096 planned chat before the meeting only (1–2 days). With the owner's choice to keep writing after meetings (D098), F18 also changes F03's after-meeting rules for every meeting (about 3 days).
### D098: Meeting chat is a lasting conversation, as in Teams (F18)
- **Date:** 2026-12-08. **Status:** accepted (owner approved F18's requirements, 2026-12-08).
- **Decision (owner's choices):** (1) Chat people (organizer, co-organizers, invited members, and signed-in people who were in a call) may chat outside calls while the chat setting is On: before, between and after calls, for every meeting (also Meet now and link meetings); this replaces F03's "read-only afterwards" (AC-F03-42) and lets people edit and delete their own messages at any time. A series has one chat and one chat setting; the setting in force at the moment applies. (2) A scheduled meeting's chat shows in invited people's Chat lists only after its first message. (3) People invited by email who aren't workspace members get the chat only once they join a call.
- **Decided for the owner** (the owner was away and asked Claude to decide, 2026-12-08; each can be changed): In-meeting only: outside a call only the organizer and co-organizers read it, and it leaves others' Chat lists. Removal from a call takes the chat away until the person is invited again. Email invitees who later join the workspace aren't upgraded to invited members. External people read but don't write when "Chat with people outside the workspace" is off. No "leave" for meeting chats (Hide only). At most 1,000 chat people per meeting; files up to 2 GB per meeting chat, as a chat.
- **Why:** the owner wants MeetApp to work like Teams (meeting chats stay open before and after); listing chats only once they have a message keeps the Chat list tidy; outsiders seeing workspace chats before joining would be a privacy risk. The other points follow Teams or the nearest existing MeetApp rule.
- **Cost:** none (no new service).
### D099: Meeting chats get chat-people rows (F18)
- **Date:** 2026-12-08. **Status:** accepted with F18's design (the owner was away and asked Claude to decide and approve; reviewed by spec-reviewer, its findings fixed).
- **Decision:** meeting conversations get rows in `conversation_members` for their chat people (amends D065's "meeting chats keep F03's rules"); in calls, signed-in people are named by account as well as by join, so reactions and "mine" match across the call and the Chat screen (amends D066). Only a named list of F14 routes serves meeting chats (messages, reactions, files, read, typing, pins, mute, hide); chat calls, polls outside calls and member lists answer 404. F03's after-meeting routes answer through the new rules and are removed in F10. The 1,000 cap counts people who became chat people by joining calls (invites and co-organizers are at most 261). With chat Off, organizers and co-organizers can still remove messages, as during a call.
- **Why:** reuses F14's list, unread, mute, pin, hide, typing, "Seen", notifications and live line instead of building them again; the named-route list keeps group-only tools closed; caution on limits and moderation follows the nearest existing rule.
- **Cost:** none.
