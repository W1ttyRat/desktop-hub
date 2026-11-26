# Decisions log

Short entries, newest at the bottom. Format: date — decision — why.

- 2026-11-22 — Electron + React + TS via electron-vite; electron-builder for packaging. — See PLAN.md.
- 2026-11-22 — Claude engine = `@anthropic-ai/claude-agent-sdk` in main, one streaming-input `query()` per tab. — Needed for follow-ups, `interrupt()`, `setPermissionMode()`, `canUseTool`.
- 2026-11-22 — Auth: (a) API key in `safeStorage` (supported); (b) this machine's Claude Code login, personal use only, behind compile-time `ALLOW_LOCAL_LOGIN` (on for `dev` and `build:personal`, off for `build:public`). — SDK terms don't allow third-party apps to offer claude.ai login.
- 2026-11-22 — "Always allow" rules live in the hub's own store per project path as `{ toolName, ruleContent? }`, converted to `allowedTools` strings at session start; never written into other repos' `.claude/`. — Keeps target repos clean.
- 2026-11-22 — Child env always built from `process.env`; mode (b) strips `ANTHROPIC_API_KEY`/`ANTHROPIC_AUTH_TOKEN`. — A stray env key must not override the login.
- 2026-11-22 — Pre-commit hook via `simple-git-hooks` blocks staged `sk-ant-` strings. — Project-local tooling, no global installs.
- 2026-11-22 — **SDK packaging (spike result, SDK 0.3.330 / CLI 2.1.330, Electron 45.4.1, electron-builder 26.18):**
  `query()` spawns a **native `claude.exe`** (~370 MB) from the optional dep `@anthropic-ai/claude-agent-sdk-win32-x64`
  (resolved with `require.resolve` from the SDK module). No cli.js, no Node → **`ELECTRON_RUN_AS_NODE` not needed**.
  Fix: `asarUnpack: node_modules/@anthropic-ai/claude-agent-sdk-win32-*/**` and always pass
  `pathToClaudeCodeExecutable` (`src/main/claude/sdkPaths.ts`). Packaged spike: reply received, Bash `git --version` works.
- 2026-11-22 — **`query({ env })` REPLACES the child env** (not merged). Source: `sdk.mjs` does `env ? {...env} : {...process.env}`;
  `.d.ts` says so; empirically a parent-only var was `unset` in the child. → `buildChildEnv()` always spreads `process.env`.
- 2026-11-22 — `apiKeySource` on the init message is what the CLI *reports* (`none` with the login, `ANTHROPIC_API_KEY`
  with an env key); it is not proof of which credential authenticated. Our mode (b) stripping keeps it `none`.
- 2026-11-22 — **OPEN RISK (mode a + public gate): an invalid env key falls back to the stored claude.ai login.**
  Experiment: dummy `ANTHROPIC_API_KEY` + normal config dir → `pong` (success, `apiKeySource=ANTHROPIC_API_KEY`);
  same dummy key + empty `CLAUDE_CONFIG_DIR` → "Invalid API key"; no key + empty config dir → "Not logged in".
  Consequences: on a PC with Claude Code logged in, mode (a)'s "Test connection" passes with any key, usage may hit the
  subscription, and `build:public` doesn't fully prevent claude.ai-login use. Possible fix: isolated `CLAUDE_CONFIG_DIR`
  for mode (a), which conflicts with `settingSources: ['user', …]` (user CLAUDE.md, skills, MCP). Decide in phase 3/4.
- 2026-11-22 — Main process is ESM (`"type": "module"`; SDK and electron-store 12 are ESM-only); preload is CJS
  (`index.cjs`) because `sandbox: true` requires it. SDK stays external (not bundled).
- 2026-11-22 — `ALLOW_LOCAL_LOGIN` from electron-vite `mode`: `dev` (serve) and `--mode personal` → on; anything else → off.
  Off means: local-login UI not bundled (verified by grep of `out/`), main forces stored mode (b) to null and `chooseAuth` throws.
- 2026-11-22 — Window close (✕) hides the HUD to the tray; tray "Quit" exits. Single-instance lock; second launch shows the HUD.
- 2026-11-22 — electron-builder: `signAndEditExecutable: false` for now (no cert); caches in project `.cache/` via `scripts/build.mjs`.
- 2026-11-22 — npm 11 gates dependency install scripts; Electron downloads its binary lazily on first run, the git hook is
  installed by the root `postinstall` (fallback: `npx simple-git-hooks`).
- 2026-11-22 — Installed SDK `PermissionMode` = `default | acceptEdits | bypassPermissions | plan | dontAsk | auto` (for phase 4).
- 2026-11-22 — **Project root = `%USERPROFILE%\Documents` only** (user's choice), not `app.getPath('documents')`:
  on this PC that known folder is redirected to `OneDrive\Dokumendid` (9 folders, mostly app data) while the projects
  live in `C:\Users\poisi\Documents` (68). Other locations are added as manual folders. The scanner still accepts
  several roots (`documentsDirs`) if that ever changes.
- 2026-11-22 — Scanner reads exactly one level (`readdir` of each root; manual folders are only `stat`ed), so it never
  enters `node_modules`. Skipped names: dot-folders, `node_modules`, `$Recycle.Bin`, `System Volume Information`.
  Symlinks/junctions count only if they point at a listable folder: Windows' legacy `My Music`/`My Pictures`/`My Videos`
  junctions fail `readdir` with EPERM and drop out; deliberate project symlinks still show.
- 2026-11-22 — chokidar 6 (ESM, Node ≥ 22.22) in `dependencies`, `depth: 0`, `ignoreInitial`, `followSymlinks: false`;
  events only trigger a 300 ms debounced rescan pushed on `projects:changed`. An `error` handler keeps EPERM from crashing main.
- 2026-11-22 — Project prefs in their own electron-store file `projects.json` (`manualFolders`, `pinned`, `hidden`,
  resolved paths, matched case-insensitively on Windows). `clearInvalidConfig: true`: a corrupt file resets instead of
  breaking the list. Main only accepts paths the scanner currently lists; manual add goes through main's folder picker.
- 2026-11-22 — Phase 3 sessions: renderer gets our own typed `SessionEvent`s (not raw SDK messages); whole assistant messages
  are rendered (no `includePartialMessages` token streaming yet). Subagent messages (`parent_tool_use_id`) are skipped.
  Tabs open the `query()` immediately (so `/commands` and models arrive from init); slash commands are sent as plain text.
- 2026-11-22 — Phase 3 uses `permissionMode: 'default'` with no `canUseTool`: reads work, anything needing approval is
  denied until phase 4 adds the permission panel. Resume = `resume: sessionId` + same `cwd`; the hub's `sessions.json`
  index (`{ sessionId, cwd, title, lastUsed }`) rejects a resume from a different folder with an explanation.
- 2026-11-22 — Markdown: `marked` with raw-HTML renderer escaping + `DOMPurify` (http(s) links only, no img/style/form);
  links get `target=_blank` and open through main's existing `setWindowOpenHandler` → `isSafeExternalUrl` check.
- 2026-11-22 — Live check found: with streaming input the CLI's `system/init` only arrives after the first user message,
  so commands/models come from `query.initializationResult()` right after open (`ready` event) and `init` carries only
  `sessionId`/`model`.
- 2026-11-22 — Phase 4 permissions: modes are the SDK's six (`default, acceptEdits, plan, auto, dontAsk, bypassPermissions`,
  verified in sdk.d.ts); sessions always start in `default` and pass `allowDangerouslySkipPermissions: true` so the HUD can
  switch to bypass mid-session (confirm dialog + persistent banner). The CLI can change mode itself (plan approval): we follow
  `system/status.permissionMode`.
- 2026-11-22 — Always-allow: rules live in the hub's own store (`permissions.json`, keyed by project path), never in the repo.
  From the CLI's `suggestions` only `addRules`+`allow` are kept; their `localSettings` destination, `setMode` and
  `addDirectories` are dropped (they'd write into `.claude/` or widen access). We return `updatedPermissions` with
  `destination: 'session'`. New sessions get the rules as `allowedTools` strings; `canUseTool` also checks the store first
  (bare tool name = whole tool; content rules = exact match or Bash `prefix:*`). Without suggestions: Bash = exact command,
  other tools = whole tool. Caveat: a bare `Write`/`Edit` rule is broad; plan mode still wins over it (live-verified).
  Bare `allowedTools` entries bypass `canUseTool` (SDK warns about `Skill`, expected).
- 2026-11-22 — **Open risk decided (mode a fallback):** keep the shared config dir in the personal build (settingSources
  need your CLAUDE.md/skills; mode (b) is yours anyway). In the public build (`ALLOW_LOCAL_LOGIN` off) mode (a) sets
  `CLAUDE_CONFIG_DIR` to `<userData>/claude-config`, so an invalid key can't fall back to a stored claude.ai login
  (cost: public users' user-level settings aren't read). Unit-tested; not run in a packaged public build yet.

## Phase 5 — Mascot core
- Mascot "Wisp" is code-drawn (droplet body, visor eyes, orbiting orbs); inputs/reducer live in `src/shared/mascot.ts` so pet window and a later Rive renderer share them.
- `blink`/`poke` are counters (Rive-trigger style); `setState(talking)` implies `isTalking`, and `useFakeVisemes` wobbles the mouth until phase 10 supplies real visemes.
- Debug panel sits on the HUD home screen; one shared `mascotController` instance for the HUD.

## Phase 6 — Mascot reactions
- 2026-11-22 — **No new main-process emission for 6a:** `sessionManager` already streams every status/text/tool/permission/result event to the renderer, so `MascotDirector` (`src/renderer/src/mascot/director.ts`) subscribes to that same stream (`useMascotHost`). Nothing in `sessionManager.ts` changed; "mascotBus" is the session event stream plus `director.onSystem()`.
- One director, one desired state: layers have fixed priority (permission > running > result hold > interaction hold > system hold > idle life) and each is gated by its own toggle (`activity`, `interactions`, `idle`, `system`, persisted in localStorage). It only dispatches `setState` when the desired state changes, so the debug buttons still work when toggles are off.
- Time and randomness are injected (`now`, `rand`, `hour`) and `tick()` runs every 250 ms, so all of 6a-6d are Vitest-covered without timers.
- 6b: eye-follow uses window-wide mousemove (400 px reach); petting = 4 horizontal direction changes within 1.5 s over the mascot; drag = press and move > 6 px (state-only; physically moving the mascot is phase 8).
- 6c: blink every 2.5-6 s, wander gaze after 20 s idle, sleep after 60 s (30 s at night, 23:00-06:00); any activity wakes it.
- 6d: night sleeps sooner, happy greeting when the clock crosses into 06:00-10:00, `online`/`offline` window events (sad while offline), `notification` (poke + curious; debug button only until git/build sources exist).
- The director runs in `App`, but the canvas only exists on the Home view; the pet window (phase 8) will show it while a chat tab is open.

## Phase 7 — Persona bubble
- 2026-11-22 — **Speech comes from the director, not a second watcher:** `MascotDirector.speak` (a callback, `null` by default) is called at the same points that set holds (done/error/permission/poke/petted/notification/online/offline/morning/sleepy), so each event is already gated by its phase-6 toggle. `PersonaSpeaker` (`mascot/speaker.ts`) owns the bubble line.
- Bank first: `src/shared/persona.ts` holds the always-working line bank, `sanitizeLine`, and `PersonaRateLimiter` (6 s between bubbles, 1.5 s floor for permission/error; fresh lines: 45 s apart, 20/hour). All pure and tested.
- Fresh lines are opt-in (checkbox, default off, localStorage `persona.settings`) because they cost tokens. The renderer asks main over IPC (`persona.freshLine`), so keys never leave main. Mode (a): direct `fetch` to the Messages API with `claude-haiku-5-5` (CSP only restricts the renderer). Mode (b): `oneShot` with `settingSources: []`, `tools: []`, `mcpServers: {}`, `maxTurns: 1`, same model. Timeout 8 s in main.
- "Never covers the chat": the bubble is in normal flow inside the mascot row on the Home view (`SpeechBubble`, `.speech-slot`), not an overlay. While a chat tab is open the bubble is not shown; the pet window (phase 8) will reuse `personaSpeaker`.
- **Prefetch stock instead of waiting (found by live test):** a mode (b) one-shot takes ~5.4 s every time (SDK process start), so waiting 2.5 s for a fresh line meant it would never show. Now the bubble always shows instantly (bank line, or a stocked fresh line); with fresh on, each shown line also triggers a background fetch for that event, used the next time it fires. First occurrence of an event is always a bank line.
- Live-tested 2026-11-22 in the real Electron dev app (own temp user-data dir, mode b): bubbles appear in ~200 ms, hide after 6 s, rate limit holds, fresh line arrives on the second poke. Mode (a) (direct Haiku fetch, id `claude-haiku-5-5` from the brief) is unit-tested only: no API key available.

## Phase 8 — Desktop pet
- Pet = second BrowserWindow (200×200 DIP, transparent, alwaysOnTop 'floating', focusable false) loading `pet.html`; second renderer entry in `electron.vite.config.ts`.
- Mascot mirroring: HUD controller → `pet:push-inputs` → main relays to pet → pet's own `MascotController.set`. Pet is hidden while HUD is visible; shown on HUD minimize or hide-to-tray.
- Click-through: window starts `setIgnoreMouseEvents(true, {forward:true})`; pet renderer hit-tests an ellipse (`petHit.ts`) on forwarded mousemoves and toggles interactivity.
- Drag is driven by main from `screen.getCursorScreenPoint()` deltas (DPI-safe, window uses `setBounds` with fixed size to avoid mixed-DPI resize bugs). Position saved in settings `petPosition`; re-clamped to a work area on show, drag end, `display-removed`, `display-metrics-changed` (`petPosition.ts`).

## Phase 9 � Rive renderer
- `@rive-app/react-canvas` as a devDependency (bundled by Vite). Wasm is bundled via `RuntimeLoader.setWasmUrl` (the default is a CDN fetch, blocked by the CSP); CSP gained `'wasm-unsafe-eval'` in both HTML files.
- `resources/mascot.riv` is optional: found via `import.meta.glob` so the build works without it; `RiveMascot` falls back to `CanvasMascot` if the file is missing or fails to load. No art was made (needs the Rive Editor/generator, a manual step), and `.mcp.json` was not added.
- Contract for the art: state machine `Wisp` with inputs `state` (index in MASCOT_STATES), `emotion` (index in MASCOT_EMOTIONS), `isTalking` bool, `lookX`/`lookY`/`visemeIndex` numbers, `blink`/`poke` triggers. HologramLayer is drawn on two overlay canvases (back/front) around the Rive canvas.
- Renderer choice is a localStorage key (`hub.mascotRenderer`), switched in the debug panel; default stays canvas. The pet window reads the same key at load (not live-synced).
- Art made with the Rive Editor MCP (`.mcp.json`, project-scoped; server lives in the desktop Editor on 127.0.0.1:9791, Editor must be open): artboard `Wisp`, view model `WispVM`, state machine `Wisp` (layers Layer 1 / Blink / Poke), exported to `resources/mascot.riv`.
- This Editor version has no legacy state-machine inputs: inputs are view-model properties (`state`, `emotion`, `isTalking`, `lookX`, `lookY`, `visemeIndex`, triggers `blink`, `poke`). `RiveMascot` therefore uses `autoBind` and writes `rive.viewModelInstance` (not `useStateMachineInput`). Gaze/mouth are data-bound with formula converters.
- Gotcha: scale keyframes/properties are in percent in the Editor (100 = 1.0); keying `1` made the Wisp 1% size.
- Free-plan export embeds a Rive watermark artboard: a black "RIVE" splash plays for a few seconds on load. Removing it needs a paid workspace (Cadet+); until then RiveMascot is optional (canvas stays the default). Animation names are not exported (empty); only the state machine is used.

## Phase 10 — Voice
- Engine: Windows' built-in `System.Speech` (offline, free, no keys, no new dependencies, nothing leaves the PC) in ONE long-lived PowerShell child (`src/main/voice/`), started on first use, killed on quit. Rejected: Web Speech API (Electron has no Google speech keys), `speechSynthesis` (only word boundaries, no visemes), Whisper/cloud STT (heavy download / API cost).
- TTS lives in the same host: SAPI's `VisemeReached` gives 22 audio-timed viseme ids; `shared/voice.ts` maps them to the mascot's 8 mouth shapes. Audio and mic stay out of the renderer, so no mic permission handler and no CSP change.
- Script is passed as `-EncodedCommand` (UTF-16LE base64): no script file in the packaged app, no ExecutionPolicy issue. JSON-lines protocol; user/Claude text is only ever sent base64, never interpolated into code.
- STT = dictation grammar, en-US only (the only recognizer installed here). Hold-to-talk: release sends the transcript as a prompt (`sessions.send`); nothing heard → "Didn't catch that."
- TTS speaks only the final text block of a finished turn of the active tab, Markdown/code/URLs stripped, capped at 700 chars. Off by default ("Speak replies" toggle, remembered). A new prompt, tab switch or pressing the mic silences it.
- Mascot: `MascotDirector.setSpeaking` forces `talking` while audio plays; `useFakeVisemes` is gated off by `externalVisemes` (real audio) and `mirrored` (pet window mirrors the HUD, so it moves its mouth too).
- Test trick: `VoiceHost.synthToWav` + `recognizeWav` (same host code) prove STT without a microphone; the Vitest loopback only runs on Windows.

## Phase 11 — Project workspace page
- The page is renderer state in `App` (`page: Project | null`, shown when no chat tab is active), not a router: the app has no routes and tabs stay mounted. The Home tab clears it.
- Git info is read in main with `git --no-optional-locks status --porcelain=v1 -b` + `git log -1` (never writes, 8 s timeout); `projects:git-info` only accepts paths the scanner lists. Missing git or non-repo returns `isRepo: false`.
- "Last session" and the sessions list come from the hub's own session index (`sessions.list`), so sessions started outside the hub do not appear.
- Notes/Todo and Terminal/Scripts sub-tabs are placeholders until phases 12 and 13.

## Phase 12 — Notes and todo
- One electron-store file `notes.json` in userData: `docs[pathKey(project)]` plus `docs['::scratch']` for the Home list. Nothing is ever written into a project folder. Main re-sanitizes every doc on read and write (`sanitizeDoc`: size caps, bad items dropped).
- The renderer owns edits (whole-doc `notes:set`), debounced 400 ms, flushed on unmount/project switch so leaving the page right after typing does not lose it. Edits apply to a ref holding the latest doc, not a render snapshot.
- Reorder is up/down buttons (no drag library). Notes are plain text (Markdown source), no preview. The scratch list is todos only.
- "Ask Claude to work on this todo" deferred: `sessions.open` has no initial-prompt parameter, so it needs a small API change in useSessions/Chat; not cheap enough for this phase.

## Phase 13 - Terminal and saved scripts
- **node-pty 1.1.0 works packaged, no rebuild needed.** It ships N-API prebuilds (`prebuilds/win32-x64/{pty,conpty,conpty_console_list}.node`, `conpty/OpenConsole.exe`, `winpty-agent.exe`), so there is no node-gyp/VS toolchain step; `npmRebuild: false` stays. It is a normal `dependency` (main bundle externalizes it).
- Packaging: `node_modules/node-pty/**` is added to `asarUnpack` (native `.node` files and the helper exes cannot run from inside app.asar). Verified with `build:personal --dir` and the packaged `Desktop Hub.exe` over CDP: shell pty, saved-script run/stream/exit, kill, and rejection of unknown project/command all worked; a hard kill of the app left no orphaned child shells.
- npm printed "install-scripts not covered by allowScripts" for node-pty; harmless because the prebuilds are used and nothing is compiled.
- The main process owns every pty (`src/main/terminal/terminalIpc.ts`). Renderer sends typed IPC only (`term:*`). A saved command's text is read from main's own store by id, never taken from the renderer; the project path must be a scanner-known project. Child env is built from `process.env`.
- Shell is `powershell.exe -NoLogo`; a saved command runs as `powershell.exe -NoLogo -Command <command>` in a pty (cwd = project, or the command's relative/absolute folder).
- ptys outlive the project page: re-opening the Terminal tab re-attaches via `term:peek` + a 200 KB replay buffer per pty. Exited runs keep their last output until re-run. All ptys are killed on app quit.
- Saved commands: `commands.json` in userData keyed by project path (re-sanitized on read/write). Run state is mirrored in the renderer (`termRuns.ts`) from `state` events; the project card shows "N running". A killed run exits with Windows code -1073741510 (Ctrl+C), shown as "stopped".
- Script panes forward only Ctrl+C keystrokes; the shell pane forwards everything. xterm is themed from the active CSS tokens and re-themed on theme change.
- Known small gap: output emitted in the instant between main answering a re-attach and the pane subscribing could be drawn twice (replay + live); not seen in testing.

## Phase 14 - Command palette and global quick prompt
- Palette (Ctrl+K, window-level capture so it works inside the chat box / terminal): projects (page), sessions, Home, theme, mascot reaction-group toggles, "Quick prompt", and every saved script of every visible project (run = `terminal.open`, then the project page opens). Filtering is a pure function in `src/shared/palette.ts`; scattered-letter matches must be close together (otherwise "amber" matched unrelated long labels).
- Global hotkey: Electron `globalShortcut`, default **Ctrl+Alt+H**, stored in `settings.json` as `{enabled, accelerator}`. Default is not Ctrl+Alt+Space: on this PC that combo is already owned by another app (the Claude desktop app's quick entry), which also exercised the conflict path.
- Conflict handling: `register()` returning false is reported as `HotkeyState.error` (shown in the Home "Quick prompt hotkey" panel); the wanted setting is still saved so it stays retryable. A failed swap leaves nothing registered. Settings UI captures a combination from a keydown; accelerators need a modifier + one key (`src/shared/hotkey.ts`). Disable = unregister.
- Quick window (`quick.html`, always-on-top, hides on blur/Esc/after send) only collects `{project, text}`. Main validates the sender, the project (must be a listed one) and sends `quick:prompt` to the HUD; the HUD owns all session tabs, so it continues the open tab for that project or starts a new session and then sends the text. "Quick prompt" is also a palette action (`quick:open`, HUD sender only), so the window is reachable when the hotkey is off or taken.
- `useSessions` gained `openTab` (resolves with the tab id); `open` wraps it.
- Not verified here: a real OS key press of the hotkey with another app focused (synthetic key injection was blocked by the tool sandbox). Registration (`registered: true`, persisted across restart), the handler path (`quick.open()` = same `present()` as the hotkey) and the whole send flow were verified live over CDP.

## Phase 15 - Background tasks and alerts
- Agreed with the user: toasts for permission needed, finished and failed (all on by default); quiet hours in v1 (one from/to window, off by default, may wrap midnight); the task list is a **drawer opened from a "Tasks" button in the title bar** (count badge, reachable from every view incl. chat tabs); the mascot only gets the cross-project summary through the existing "Claude activity" toggle (no new toggle).
- Aggregation lives in main: `src/main/tasks/tracker.ts` (`TaskTracker`, pure, no Electron) is fed by `sessionIpc.broadcast` (every `SessionEvent`), `SessionManager` open/close hooks and the pty state events in `terminalIpc`. One `Task` per open Claude tab and per saved-command run (shell ptys are not tasks). States: idle (not listed), running, waiting (pending permission), done, failed. `src/shared/tasks.ts` holds the contracts and every pure helper (summaries from tool calls, quiet hours, toast rules); the first pending request stays the one shown/answerable until resolved.
- A finished/failed task stays in the list until dismissed (✕, renderer-local) or until it starts again; a script stopped from the HUD (`stopped` flag set in `term:kill`) just leaves the list: neither done nor failed. An interrupted session turn without a result goes back to idle.
- Toasts: Electron `Notification` from main, only when the HUD is not focused (the user is looking otherwise), filtered by `shouldToast` (master + per-event + quiet hours) and `toastFor` (a new permission request, finish after real work, any failure). Notifications are kept referenced until closed (a collected one never fires 'click'). Click → `showHud()` + `tasks:focus` → the HUD opens the session tab or, for scripts, the project page. Toast settings are in `settings.json` key `notify`, always read through `sanitizeNotify`; UI is the "Notifications" panel on Home. Every shown toast also logs one `[toast]` line to the main-process console (that is how it was verified without OS-level access).
- Where it shows: tab dot (waiting amber / failed red / done green, else the raw session status), project card tags ("needs you", "session working", "session failed", plus the existing script count), title-bar Tasks button + badge, tray tooltip + a disabled menu line with the summary, and a 16px tray icon with a corner dot (waiting amber > failed red > running green; painter in `tasks/badge.ts`, unit-tested).
- Drawer rows give inline Allow / Deny for a waiting session (reuses `sessions.respondPermission`; no "always allow" inline on purpose), Stop (`sessions.interrupt` or `terminal.kill`) and click-to-open.
- Mascot: `MascotDirector.onTasks` (fed by `tasks:changed`) treats running scripts like busy tabs and reacts to their exit (happy/sad + done/error line); new persona event `multitask` ("juggling several things") fires once when the number of running+waiting tasks rises to two or more. Session reactions are unchanged (`onSession`).
- Verified live (dev app over CDP, real SDK): two parallel sessions in different projects with states visible from Home, a permission request that produced a `permission` toast while the HUD was minimized and was answered with the drawer's Allow, finish toasts, a failing script (exit 3 → failed + toast) and a stopped script (removed). Not seen: clicking a toast, tray icon pixels.
- Quirk: the user's global Claude settings auto-allow some Bash commands (echo, python --version), so permission tests need a command outside those.

## Phase 16 — PC notifications
- Options weighed: (1) Windows `UserNotificationListener` (WinRT), (2) Microsoft Graph polling, (3) taskbar badge. Chose (1): works for any app incl. new Outlook and Teams, no account login or Azure app registration; (2) is Outlook-only and heavy; (3) has no reliable API. A probe on this PC showed access already `Allowed` for an unpackaged PowerShell 5.1 process, and Outlook toasts carry AUMID `Microsoft.OutlookForWindows_8wekyb3d8bbwe!Microsoft.OutlookforWindows`.
- No native module: one `powershell.exe -EncodedCommand` child (same pattern as voice) polls `GetNotificationsAsync(Toast)` every 3 s and prints only `{id, app}`. Titles and text are never read, stored or sent. If Windows denies access the HUD says where to allow it.
- First poll after start is a baseline (toasts already in the action center do not trigger); ids that disappear drop out of the seen set. Source = Outlook if the app id matches /outlook|olk/i, else Other.
- Switches (`settings.pcNotify`, sanitized): master (default off, since it polls and needs Windows permission), Outlook (default on), Other apps (default off). The child runs only while the master switch is on; killed on switch-off and before-quit.
- Reaction reuses `director.onSystem({type:'notification'})` (so the mascot's "system events" toggle also applies); `director.ts` needed no change.
- Not verified: a real Outlook mail (synthetic toast from the PowerShell app id was seen as `other`).

## Phase 17 - Scheduled routines
- Scope chosen (phase file left it open): ONE built-in routine, the morning briefing = new commits per project (all branches) since the last briefing plus uncommitted-file counts. Deliberately no Claude call: free, offline, deterministic, nothing to authorize. A generic routine/prompt scheduler is left for later.
- Runs in main (`routines/routinesIpc.ts`): checked every 60 s and 5 s after launch. Due = enabled, today's slot passed, `lastRun` before the slot, weekday if weekdays-only. So a PC that was off at 08:00 catches up on next launch; a manual run before the slot does not suppress it. A run always stamps `lastRun` (even on failure) so it cannot loop; overlapping runs are ignored.
- Window = since `lastRun`, max 7 days, 24 h when never run. git is asked with an ISO `--since` (a bare unix number was misparsed by git). Projects: visible, not missing; scanned 4 at a time; only subjects (max 5/project) and counts are stored in `settings.json` (`routinesLast`).
- `lastRun` is owned by main; the renderer cannot set it. Toast follows the phase-15 rule (only when the HUD is not focused), click shows the HUD. Mascot: new `MascotSystemEvent` `briefing` -> happy + persona `morning` line, under the existing "system events" toggle.

## Home split into subpages + anime mascot (post phase 18)
- Home is now a left icon rail (`HomeNav.tsx`) with one subpage at a time: Projects (default), Scratch, Quick prompt, Alerts, Routines, Mascot, Settings (link status). Last section is remembered in localStorage (`hub.homeSection`).
- Canvas mascot redrawn as an original anime/manga-styled girl (`drawAnimeGirl.ts`, theme colours for hair/eyes). The Rive file still holds the old "Wisp" art; the canvas renderer is the default.

## Mascot restyle: "Shard" (post phase 18)
- Canvas mascot replaced by `drawShardGirl.ts`: flat two-tone polygon shards, swept blade crest with floating fragments, cat-eye liner, cheek glyphs, ear fin. `drawAnimeGirl.ts` removed.
- Inspired by a faceted cyberpunk-anime look the user shared; only the style vocabulary is used. Face plate, ringed round eyes, zigzag mouth, full mane and pink/mint palette of the references were deliberately not used. Colours stay on theme tokens (no hardcoded pink).
- Glitch pass (`glitch.ts` pure + tested, `glitchPaint.ts`): fires on poke, state/emotion change, idle every 6-14 s; offscreen buffers are created lazily and used only while active, so the always-on pet costs nothing extra at rest.
- Pet hit ellipse widened (`petHit.ts`) for the larger crest. `curious` now has its own look (bigger right eye, raised brow, extra tilt).

## Phase 19 - Notes and todos -> Claude session
- `sessions.open(project, resumeId?, draft?)`: the draft is kept on the tab and used once as the composer's initial text (focused, caret at end). It is never sent automatically, so model and permission mode are the tab's normal defaults and the user can edit first.
- Prompt/copy text is built in `src/shared/notesPrompt.ts` (pure, tested): one todo -> its text; several -> a `- [ ]` checklist; notes -> wrapped with a trailing blank line to type a request. Copy of todos is always the checklist.
- Clipboard goes through main (`clipboard:write`, string only, max 200k chars): the sandboxed preload has no `clipboard` module.
- Multi-select: clicking a todo's text toggles selection (the checkbox stays "done"); a bar with Start session / Copy / Clear appears when something is selected. Selection is in memory only.
- Scratch list: `ProjectPicker.tsx` (same palette look, `filterPalette` and keys as Ctrl+K) asks for the project first.
- Optional "mark todo done when the session finishes" not built: it needs a tab -> todo link across restarts; left for later.
- Verified live in the dev app over CDP: scratch multi-select -> picker -> prefilled tab in the chosen project; project single todo and notes -> prefilled tab in that project; copy of a todo and of notes read back with `Get-Clipboard`. Test data restored afterwards.

## Phase 20 - Session organization
- Drag and drop = native HTML5 DnD, no library (`hud/dnd.ts`). The dragged item is kept in module state, not only in `dataTransfer` (unreadable during `dragover`), which also lets CDP drive synthetic drags. Rows, group headers and tabs are `draggable`; the grip is only a visual hint.
- Model (`src/shared/sessionOrg.ts`, pure + tested): per project `{ names, pinned, groups[{id,name,collapsed,items}], loose }`. Sessions not placed anywhere count as ungrouped, newest first, on top. Pinned sessions float to the top of their own container (ungrouped list or group); a drop above pinned rows lands right below them; keyboard steps stay within the pin class.
- Stored in userData `session-org.json`, keyed by `pathKey`, written whole on each change (same pattern as notes), sanitized in main. Ids not in the index are kept, not pruned (an entry may come back).
- Custom names live only in the org store; the index `title` (first prompt cut to 60) is never overwritten, because resume reads it back.
- Search: case-insensitive, every term must appear in the custom name, title or the new index field `firstPrompt` (first prompt up to 2000 chars, written from phase 20 on; older entries fall back to the title). Full-text search over SDK transcripts not done: it would mean reading every JSONL transcript, not cheap.
- The 200-entry session index cap now never evicts pinned, named or grouped sessions.
- Keyboard fallback: Alt+Up/Down on a session row or group header, Alt+Left/Right on a tab, "Move to group" select per row; focus is put back on the moved item (via `setTimeout(0)`, not rAF, which stops on an occluded window).
- Tab order is in-memory only: tabs are live processes and do not survive a restart, so there is nothing to restore.
- Custom names and pins also show in the project page "Last session" cell and the card "Resume…" list. Escape cancels a rename (a ref stops the blur that follows the input removal from saving).
- Live check ran in a second dev instance with `--user-data-dir` pointing at a scratch copy of userData (the user's running dev instance was left alone; real data untouched).

## Phase 21 - Start with Windows + attention report
- Outlook research: Microsoft Graph needs an Azure app registration + OAuth (heavy, a secret to keep); reading toast text from `UserNotificationListener` needs nothing new (same Windows permission as phase 16). Chosen: a one-shot snapshot of the action center (`report/snapshotScript.ts`), so "mail" = Outlook toasts still waiting there, not a true unread count. Calendar source not built (it would need Graph).
- Privacy: by default only app ids are read, so mail shows as one count line. The switch "Also read notification titles and text" adds the text as `ReportItem.detail`; details live in main's memory and the renderer only, and `stripDetails` removes them before `reportLast` is written to `settings.json` (checked on disk after a run with the switch on: 0 `detail` keys). Never sent to Claude; the optional Claude summary was not built.
- Report = one card per source (tasks needing you, mail, other notifications, git, todos), each with its own switch; cards and items ordered by urgency (permission 100 > failed 90 > mail 70 > notification 50 > uncommitted 40 > commits 30 > todos), empty cards dropped, a card that could not be read is kept with its error. Items jump: task -> tab/project page, project -> project page, others -> Home section.
- Once per day = checked once, 5 s after launch, not on a timer: due when enabled, any source on, and `lastRun` before today 00:00. A run always stamps `lastRun`; a manual run counts as the day's run. `lastRun` is owned by main.
- Git source reuses the phase 17 scan (window since the last briefing, 24 h default) and does not touch `routinesLast`. Tasks source is mostly empty right after a launch (sessions do not survive a restart); it matters for Run now.
- Auto-start: `app.setLoginItemSettings({ openAtLogin, args: ['--startup'] })`, only when `app.isPackaged` (in dev it would register electron.exe, so the checkbox is disabled there). Re-applied on every launch so an updated exe path stays current. A `--startup` launch removes the HUD's ready-to-show handler and shows only the pet; the tray stays; clicking the pet or the report toast shows the HUD.
- Mascot greets through the existing `briefing` system event when a report finishes.
- Verified live (dev app over CDP, isolated userData): Run now with real data (20 Outlook toasts, other apps, 16 projects), per-source switch, item jump (mail -> Alerts), opt-in subjects (in memory yes, on disk no), auto-run on the first launch of a "new" day (lastRun set to 26 h ago) with toast logged, and `--startup` showing only the pet. Not verified: registering the login item and a reboot (needs the installed app), clicking the report toast.

## Phase 22 - Usage list
- Source: the SDK result's `modelUsage` (per model, cumulative per `query()`), not `usage` (main loop only). Stored as entries per (session, day, model) in userData `usage.json` (`src/shared/usage.ts` pure + tested, `src/main/usage/usageIpc.ts`).
- Cumulative -> increments: on each result only what exceeds what is already recorded for that (session, model) is added, to today's entry. So a long session splits across days, a resumed session (whose first result already carries earlier turns, per SDK docs) is not counted twice, and a total below the recorded one (/clear reset) counts whole. Sessions resumed from before phase 22 have their earlier turns counted on the first day they run again.
- Sum of entries per session equals the tab's cost chip (checked live: 0.169992 both). Cost is an SDK estimate, not a bill.
- Hub row: persona lines via the SDK one-shot are recorded from the result message (source `persona`, project null, shown as "hub (one-shot calls)"). A direct Messages API call (mode a) records tokens only, cost 0 (the response has no cost; untested live, no key). The morning briefing / report make no Claude call, so nothing to record.
- Weeks start on Monday (local). Page: bars per project/day/week/model, sessions sortable by cost/tokens/last day (max 200 shown), CSV export through a save dialog, Clear needs a second click. Project page cell "Usage this week" links to the page via the existing Home section request.

## Phase 23 — Git toolbar
- One generic write channel `git:run` with a typed `GitAction` union (+ read channels status/branches/log/stashes/diff), all in `src/main/git/`; parsers and name/path validators live in `src/shared/git.ts` so Vitest covers them without Electron. Main only accepts paths that the project scanner lists, refuses option-like branch names, stash refs other than `stash@{n}`, and file paths outside the repo; git is always `execFile` with `--` before paths.
- Git's text is passed through as-is: success returns stdout, or stderr when stdout is empty (push/fetch/switch report there); failures return stderr. Child env is built from `process.env` plus `GIT_TERMINAL_PROMPT=0`, `GIT_EDITOR=true` so nothing can hang on a prompt.
- Pull is `--ff-only` (never opens a merge editor). Push never runs by itself; with no upstream it uses `--set-upstream origin <branch>`. Force push is `--force-with-lease`.
- Destructive actions (discard, force push, branch delete which uses `-D`, stash drop) are confirmed with an inline bar in the renderer before the action is sent. Stash includes untracked files.
- Commit message: a one-shot SDK call (no tools, no setting sources, Haiku) over `--stat` + staged diff capped at 24k chars; the text lands in the editable box, nothing is committed automatically. Usage is recorded under source `git`.
- The panel stays disabled until the lists are refreshed after an action (avoids clicking stale rows) and refreshes on window focus (external edits); the phase 11 dashboard reloads on `git:changed`. No file watcher on the repo.

## Phase 24 — livelier pet
- Cursor polling lives in main (`windows/pet.ts`, 50 ms, only while the pet is shown, sends only when the quantized gaze changes); it sends gaze + distance to the HUD renderer, where the director already runs, and the existing mirror pushes the inputs to the pet. Gaze math is `shared/gaze.ts` in DIPs, so mixed-DPI monitors work (window bounds and cursor are both DIPs).
- Central throttle is `shared/reactions.ts` `ReactionGate` used by the director for every bubble: per-reaction cooldown, global 2.5 s gap, `important` (permission, error, done, offline) skips the global gap, calm/normal/lively = cooldown ×2 / ×1 / ×0.5. Persona limiter (6 s) still sits behind it.
- Any cursor movement while the pet shows counts as user activity (keeps it awake; the first movement after sleep = wake-up). Positions are never stored.
- New toggles: pet hover, pet click, pet wake-up. Long idle → sleepy and session/script events already existed (idle / activity toggles). App focus switch reactions NOT built (needs a polling window watcher; not cheap).

## Phase 25 — Layout approach
Own snap grid instead of a library (react-grid-layout): 12 columns, 40 px rows, pure model in `shared/layout.ts` (push-down collisions + gravity), pointer-event drag/resize in `PanelGrid`. Fewer dependencies, easy to unit-test, themed to the HUD. Saved per page (`home`, `project`) in userData `layouts.json` via main; saved layouts are re-read against current panel defs (unknown dropped, new added, clamped). Under 760 px width panels stack in reading order and drag/resize is off. Home panels live in a new Dashboard section; other Home sections stay single pages. Panel pop-out windows (optional task) not built. Panel content is inert while editing so clicks cannot hit buttons by accident.

## Phase 26 — fixes, clarity, browser, mascot touches
- **Saved commands keep a usable shell.** The pty now runs `powershell -NoExit -Command <bootstrap>`; the command text goes in the `HUB_CMD` env var (no quoting issues) and runs via `Invoke-Expression`. When it ends the shell prints a hidden OSC marker (`ESC ] 777 ; hubdone ; <code> BEL`); main strips it (`scanDone`, chunk-safe) and turns it into the run's "exited (code)" state. The pane is fully interactive afterwards. Stop still kills the whole pty; re-running closes a finished-but-alive shell first. A user typing `exit` ends the pty (state already final).
- **Interrupt ≠ failure.** `tab.interrupted` is set by `interrupt()` while running; `classifyResult` maps `error_during_execution` + interrupted to "Stopped" (a notice, result `isError:false`), anything else keeps "Turn failed". The tracker/mascot therefore also see a stop as non-failure.
- **Claude-using audit** (`shared/features.ts`). Calls the SDK/API: sessions, persona fresh lines, commit-message writer, quick prompt (it starts a session turn), notes/todos → session, connection test. Does NOT: morning git briefing (plain `git`), attention report and all 5 of its sources (git, files, Windows notification listener, hub tasks, notes), usage, browser, praise, break reminders. In dev builds `<Feat>` colors those labels and adds a "Claude" tag; in a build it renders plain text. The command palette entries are not colored (palette items are plain strings).
- **Browser tab** = main-owned `WebContentsView` per tab (not `<webview>`), drawn over the HUD at the bounds the renderer reports; partition `persist:hub-browser`, sandbox on, no preload, all permission requests denied, `http(s)` only (also enforced on `will-navigate`/`will-redirect`/popups, URLs with credentials refused), max 8 tabs. The view is hidden while the palette or tasks drawer is open (a native view would paint on top). The HUD's own CSP is unchanged. Optional setting "open links from Claude replies in the browser tab" (Home → Settings, localStorage).
- **Praise** = persona event `praise` (important priority, 3 s cooldown) + new `praise` mascot toggle; **break reminders** = `shared/breaks.ts` `BreakTracker` (off / normal 60 min / often 30 min of continuous activity; a 5 min pause restarts the clock; snooze 30 min; blocked while a permission prompt is pending and retried next tick; goes through the gate). Activity = anything that touches the director plus running sessions. Settings in the Mascot section; debug button "remind me now".

## Phase 27 � living mascot
- **Roaming = a click-through overlay inside the HUD, not a second window.** `RoamLayer` (fixed, `pointer-events:none`) holds one small `CanvasMascot` (96 px, 30 fps cap, draws nothing while `document.hidden`). Only the character while it stands still (`.roam-hit`) and an open question take the pointer, so it never blocks clicks while walking. Position goes straight to a CSS transform (no React renders per frame).
- **Panels come from the DOM, not the layout model.** Every 400 ms (and on page change/resize, only while visible) it measures `.titlebar`, `.tabs`, `[data-panel]` (the PanelGrid items, so layout edits are followed) and Home's plain `section.panel`s. `shared/roam.ts` turns them into perches (panel top edge, bar bottom edge, a floor); too narrow or too high ones are dropped. If its perch disappears (page changed) it jumps to the floor.
- **Behavior = weighted pick + a walker that cannot teleport.** `pickBehavior` weights wander/sit/peek/stretch/nap/lookCursor/inspect by mood (sleeping: nap only, happy wanders, worried sits) and activity (busy sessions: it sits and watches). Moves are walks (55 px/s, 140 when far or directed) or eased jump arcs between perches; Vitest bounds the per-frame displacement over a 10-minute run.
- **Poses are a transform on the existing drawing** (`shared/pose.ts`: walk bob, run lean, sit squash, sleep, wave, think, surprised hop, stretch), plus `facing` mirroring; the bust art has no legs, so no new art. `pose`/`facing` are new `MascotInputs`; Rive ignores them, so the Rive path is unchanged.
- **Privacy:** the watcher (`watchBus`, in memory) sees only the kind of page, a dirty-file count, a todo the user just added (its text goes only into the button the user may press) and session result status. Nothing is logged, stored or sent; no screenshots, no key/mouse logging (the pointer position is used only for gaze and is dropped after 8 s idle).
- **Questions** (`shared/ask.ts`): one open at a time, global gap by chattiness (quiet never / normal 4 min / chatty 90 s, longer after refusals or the 20 s timeout, up to 4x), same question key at most every 10 min. Chattiness is a new setting next to the reaction level (Mascot section); remarks use the existing `ReactionGate` (new events `remark`, `todo`, `dirty`) and the new `roam` toggle. Claude-written lines stay the optional persona path. Buttons: start a session for a new todo (reuses the quick-prompt path), show the Git panel on a dirty tree (opens the project page, the mascot walks to the panel).
- **HUD to pet continuity** reuses the existing input mirror (mood and state carry over). The pet adds its own pose: waves on arrival, sleeps when asleep, and every 7-16 s (idle/happy only, roam on, not hovered/dragged) asks main for a stroll along the desktop edge (`strollTarget`: same height, 120-420 px, turns at walls; 2 px per 33 ms `setBounds`, stops on drag/hide). Strolls are not saved; the saved position is where it comes back to. The HUD roam toggle is forwarded to the pet. Restoring the HUD keeps the roamer where it was (it is only paused while hidden).
- **Not measured:** CPU idle/roaming was not measured in a running app (code + Vitest + build only); the frame cap and hidden-pause are the levers if it is too high.

## Phase 28 — phone notifications
- **Research (options):** (a) Claude/Anthropic mobile or Remote Control: exists for Claude Code sessions in the official app, but not for sessions the SDK starts in this hub, and it would mean mimicking Claude Code; rejected. (b) **ntfy.sh**: one HTTPS POST, free app on iOS/Android, self-hostable, no account needed; **chosen default**. (c) Pushover: paid app, token + user key, fine but extra secrets. (d) Telegram bot: needs bot creation + chat id, more setup. (e) SMTP: needs credentials for a mail account, worst secret to store. Others can be added behind the small `PhoneSink` interface (`src/main/phone/sink.ts`).
- **Secret = the ntfy topic.** Stored with `safeStorage` (`phoneTopic`, base64), write-only over IPC (`phone:set-topic`); the renderer only ever sees `hasTopic`. Errors are scrubbed of the topic and any URL before they are stored or shown (`scrubError`). Topics are validated 6-120 chars `[A-Za-z0-9_-]`. The server must be https (http only for localhost) with no credentials in the URL.
- **Flow:** the three existing alert points (task toast, morning briefing, attention report) call `notifyPhone` first, independent of the Windows toast switches. The phone has its own master (off by default), per-event switches (permission/finished/failed on, briefing/report off), quiet hours, hide-names, min gap (30 s; permission requests ignore the gap), and "only when away" (HUD not focused or PC idle 2 min).
- **No duplicates:** dedupe key per event (`kind:taskId:since`, `briefing:at`, `report:at`) kept 10 min in `PhoneThrottle`.
- **Never blocks the tracker:** `notify` is fire-and-forget inside try/catch; sends retry with 2 s / 10 s / 30 s backoff; the last result (ok/error, time) is shown in the settings panel.
- **Privacy:** message text is one short line (`safeLine` strips Windows/posix paths and `sk-ant-` strings, clips); permission messages carry only the tool name; "hide project names" sends generic text only.
- **Not run live:** no phone/topic available here; code + Vitest (formatting, throttle, quiet hours, retry, sink) + typecheck only.

## Phases 29-31 — planned from user notes (2026-11-23)
- **29 Full-body Shard:** bust framing is dropped; a limb rig replaces whole-body pose transforms. The Rive Wisp stays a bust (known mismatch).
- **30 Zap movement:** zap/glitch-teleport becomes the default travel style and supersedes phase 27's "non-teleporting" rule; the old smooth walk stays as a setting. Flash rate is capped (about 3/s) with a calm mode.
- **31 Statistics:** hand-written SVG chart kit, aggregation in main over data already stored (usage, sessions, git log, tasks); a small capped event log only for what is not stored yet; no input logging.

## Phase 29 - Full-body Shard (2026-11-23)
- Rig is pure data in `src/shared/rig.ts` (angles from straight-down, forward kinematics, `RigSmoother`); the canvas only reads it. Hip height is solved from the legs so feet are anchored for every pose; `poseTransform` (phase 27) stays in `shared/pose.ts` but the canvas no longer uses it.
- Canvas is tall: aspect `MASCOT_ASPECT` = 1.55 (h/w). `CanvasMascot` `size` is now the character HEIGHT; heights per place and size setting are in `MASCOT_HEIGHTS` (panel/roam/pet x small/medium/large, default medium).
- Size setting lives in HUD localStorage (`mascot.scale`), applied to the controller as the `scale` input, which is mirrored to the pet with the other inputs (no new IPC). Selector is on the Mascot panel.
- The pet window is a fixed square (`PET_WINDOW` = 360 = largest pet height); the character stands at its bottom centre, so window position/clamp/stroll code is unchanged. The window is click-through outside the silhouette (`petHit.ts` takes the character height).
- Roam: `CHAR_SIZE` removed; feet (perch point) are at `GROUND` (98.5 %) of the character box. Roam hit button covers most of the tall box.
- Rive Wisp is unchanged: still a square bust with its old sizes (260 HUD / 200 pet); it ignores the size setting and, in the pet window, sits top-left of the larger window against the full-body hit area. Use the canvas renderer (default) for the pet.

## Phase 30 - Zap movement (2026-11-23)
- Sequencing is pure in `src/shared/zap.ts` (`planHops`, `ZapRunner`, `ZapFx`, timings). `Roamer` gets `style` (`zap` default / `smooth`) and `calm`; a zap plan replaces walk/jump for every move. Phase 27's "non-teleporting" tests now run with `style = 'smooth'`.
- While a zap runs the roamer's position is the hop start during `out` and the target from the gap on, and the gap draws no body, so nothing is ever drawn or clickable at the old spot. The roam hit button exists only when it is settled and no zap/materialize effect is running. Cancelling a zap (`react`, new `goTo`) lands on the target first.
- Painting stays in `CanvasMascot` through an optional `zap` source (`zapPaint.ts`): it reuses the glitch painter (forced level) and adds squash, clip reveal, static and ring. No source or `null` view = no extra work. The afterimage is one DOM element animated with the Web Animations API, not a second canvas.
- Calm timings give one flash of at least 1/3 s (out + shortest gap + in) and never stutter, which is what holds the 3-flashes/s cap; normal stutter hops are deliberately faster.
- Settings (movement style, calm) are HUD localStorage (`mascot.moveStyle`, `mascot.calm`) on the Mascot panel; the HUD tells main over a new `pet:move` channel.
- Pet: main drives the beats. A stroll sends `pet:zap out`, moves the window (target clamped with `clampPetPosition`) after out + gap while the pet is invisible, then sends `in` and `end`; mouse events are ignored for the whole zap and the pet renderer disables its hit test while its effect runs. `smooth` keeps the old 2 px/33 ms slide.
- Handoff: on minimize the pet window materializes (zap in) and on restore the HUD layer materializes where the character stands (visibilitychange). A zap OUT from the HUD before minimizing was not built: the window is minimized instantly, so there is nothing left to animate.
- No audio (hook left out). Rive unchanged (ignores zap).
- Not run live; CPU not measured.


## Phase 31 - Graphs and statistics (2026-11-23)
- No chart library: six small SVG components in `src/renderer/src/charts/` (Sparkline, BarChart, StackedBars, LineChart, Donut, Heatmap) + StatTile. Pure math (`scale.ts`: nice axis, integer axis for counts, arcs, heat levels, formats) is tested. Series colors are CSS vars `--c0..--c5` mixed from the theme accents, so all 3 themes work. One HTML tooltip per chart, driven by hover and keyboard focus of each mark (`tabIndex=0`); transitions off when "calm" or `prefers-reduced-motion`.
- Aggregation is pure in `src/main/stats/aggregate.ts` (`buildStats`), fed by main with usage entries, the event log, commit times and todo counts; the renderer only draws. Day buckets are built by calendar arithmetic (`new Date(y, m, d - i)`), never `86400000` ms, and hours use local `getHours()`; tests run with `TZ=America/New_York` across both DST changes.
- New `stats.json` event log: `{t, kind, project}` only, kinds whitelisted on write and on read (`turn-start/end, tool, permission, task-done/failed, todo-add/done, poke, praise`). Capped at 5000 events and 200 days; "Clear event log" on the Statistics page. The renderer may log only `poke` / `praise` over IPC. No prompt text, tool input or summaries are read or stored. Todos are diffed in the notes IPC handler (counts only).
- Deviation from the plan sketch: none stored beyond that, but run time is derived by pairing `turn-start` with the next `turn-end` of the same project (ignoring pairs over 6 h). It is approximate with parallel tabs in one project, and the Statistics page says "~". Sessions per day = distinct session ids in `usage.json`. Todo burn-down is reconstructed from today's open count and the logged adds/dones, so it is only exact since the log started.
- Commits come from `git log --since=90.days --format=%ct` per project (`gitRun.commitTimes`), up to 3 repos at a time, one 90-day fetch cached for 60 s and shared by every period and panel; non-repos give nothing. Most-changed files use `--name-only` for the one project.
- Layout: new Home panels `stat-usage`, `stat-activity`, `stat-tasks` and project panel `stats` are picked up by the existing layout migration (saved layouts get them at their default spot). Checked live with a real saved layout.
- Mascot: new persona event `stat` (record cost day or spike; needs 3+ earlier cost days). Fired from the HUD after usage changes, through `ReactionGate` (10 min cooldown) and at most once per calendar day (`stats.notableDay` in localStorage). It is not tied to the roam toggle (follows "activity").
- Usage page keeps all its test ids and CSV export; a 30-day cost line and project donut were added above the bars.
- Verified live (dev app over CDP, isolated userData copy): Statistics page with real data, all 3 themes, tooltip on keyboard focus, dashboard panels appearing in an existing saved layout, project Stats panel. Not checked by hand: the layout editor (drag/resize/hide) on the new panels, the empty state with a fresh profile, the mascot remark on a real record day, event-log recording during a live session (only unit-tested).

## Phase 32 - Slim Shard (2026-11-23)
- Owner verdict was "too bulky, blocky". Kept the procedural canvas; new u = head width (0.3 of canvas width), so bones were rescaled (`BONES`, `SHOULDER`, `HIP_X`) and the proportions are in `SHARD_DIMS`, read by the drawer, `shardSilhouette()` (hit-test) and tests.
- The head is still authored in the phase 27 face units and drawn through one `ctx.scale(headScale)` (0.543, so the face is ~1.0u wide, taller relative to the slimmer body); the hair crest is squeezed (0.75 x 0.82) to stay within 1.9u. This kept eyes/mouth/brows untouched. Torso is a tapered curved shape, knee diamonds and the extra chest panels are gone, one diagonal panel stays.
- Total height is ~3.8 heads (target said ~3.5 with a 1.3u torso; these two conflict, torso 1.3u won). Canvas aspect stays 1.55 (figure fills ~90 % of the height, surprised hop lowered to 0.35u so the crest is not clipped).
- `petHit.ts` now derives its ellipse/boxes from `shardSilhouette()` instead of hard-coded numbers; roam/zap feet logic is unchanged (soles still at `GROUND`).
- Checked in a pose sheet (all poses, 3 themes, rendered by headless Edge): feet on the ground line. Not run live in Electron.

## Phases 33-35 - Capri-style sprite redesign, planned (2026-11-23)
- Owner asked to rebuild the mascot on the same technique as github.com/lachydotmcg/capri-desktop: hand-drawn PNG sprite strips (384 px cells, per-clip frames/fps/loop/shift), blink + mouth overlay clips, own facing-left art for asymmetric clips, lazy clip loading, per-pixel-alpha layered window. Technique only: its code and art are PolyForm Noncommercial and its character is third-party fan art, so nothing is copied; credited here as inspiration.
- Engine: Electron sprite player in the existing transparent pet window, not a native C# helper (same visible result, no .NET in the build). Window rects for perching come from a PowerShell host like the voice/notification ones.
- Art: Shard stays, redrawn softer (anime proportions). Two styles baked from one drawing by a build script: Smooth and Pixel (palette snap + 1 px outline), switchable in settings. Owner reviewed samples of both.
- AI art: no free image-generation MCP connector found (Adobe connector is listed; pricing not checked, likely needs a paid plan). Phase 35 uses the owner's browser + Google sign-in with Gemini's free tier, stops at any paywall, downloads only with approval.
- Split into 3 phases (engine + base art, behaviours, AI art) to keep one phase per session.
- Phase 35 generator check, early run (2026-11-23): Gemini on the owner's Google One (Plus) plan, Images mode ("Nano Banana"), model menu "Hydrogen" with thinking High ("Deeper analysis"/Neon is locked on Plus), aspect 16:9. Character sheet from `docs/mascot-ai-prompts.md` worked first try and looks on-model. Strip prompts that say "Sprite sheet: ..." errored or got a text-only refusal; starting the prompt with "Generate an image:" worked. Idle and perch 6-frame strips came out in one row on magenta, but figures overlap cell edges, spacing is uneven and hands/hair/pose drift between frames, so they need slicing by figure (not by fixed cells), anchor alignment and likely hand cleanup before they animate cleanly. Images carry Gemini's watermark/SynthID. Nothing downloaded yet.
- AI characters in the app (2026-11-23, owner request "make 2 more different looking mascots ... have them as the main mascot"): Gemini made two more original character sheets, Volt (amber bob, teal visor, tech hoodie) and Nyx (silver twin tails, violet halo, tech kimono; green background). All 5 Gemini images were downloaded with the owner's go-ahead into `art-src/ai/` (gitignored). `scripts/cut-ai-mascots.py` (replaced in phase 35 by `npm run pack:ai -- --figures`, same logic in TypeScript) keys out only background connected to the image edge so Shard's magenta collar/boots survive, despills green for Nyx, crops the front view and writes 720 px tall PNGs to `src/renderer/src/mascot/art/`.
- Rendering: a stopgap ahead of phases 33-35. `CanvasMascot` draws the chosen picture (`drawPicture.ts`: breathing, talk bounce, walk bob, rig lift/lean, sleepy tilt, poke wobble) instead of `drawShardGirl`; facing, glitch, zap and the hologram layer are unchanged. No blink or mouth animation (single still). Character setting (`mascot.character` in localStorage, shared by HUD and pet windows via the `storage` event) on the Mascot page: Shard (default), Volt, Nyx, or "Shard (classic, code-drawn)". Rive only applies to classic. Pet hit-test uses the picture's alpha mask (`pictureLayout.ts`). Pictures ignore theme colors.
- Verified live in an isolated instance (copied settings, CDP): the desktop pet draws all three, and switching the setting in the HUD changes the pet immediately (Nyx, Volt, Shard captured); AI Shard was seen roaming the HUD right after launch. Not seen live: the HUD roam layer and Mascot-page panel after a switch (the test HUD stayed occluded, so it did not redraw), and pet hover/drag on the new alpha hit area (mirrored by facing).

## Phase 33 - Sprite Shard (2026-11-23)
- Why sprites: the owner wanted the technique of capri-desktop (PNG strips with per-clip frames/fps/loop/anchor, blink and mouth overlay clips, lazy loading) with a different look. Technique only; no code, art or names taken from it (its licence is PolyForm Noncommercial and its character is third-party fan art). Electron sprite player, not a native C# helper.
- Shard replaces the old character list entry: `shard` is now the sprite figure (default); the AI still of Shard (`art/shard.png`) and the code-drawn `classic` are gone, Volt and Nyx remain single pictures. A stored `classic` falls back to the default. Rive (`RiveMascot`, `riveAsset`, `mascot.riv`, the `@rive-app/react-canvas` dependency, the renderer toggle) and `drawShardGirl.ts` are removed; `shardSilhouette()` is gone, the pet hit-test reads the alpha of the frame the player drew last (nothing is grabbable before the first frame).
- Pipeline: `scripts/bake-mascot.ts` (run by `tsx`, devDependencies `tsx` and `@napi-rs/canvas`, no native build) draws `art/drawShard.ts` (relative imports only, a minimal `Ctx2D` type so it works with the DOM and napi contexts) in two passes: `art` in fixed key colours and `mask` (flat R/G/B coverage of primary/secondary/glow on black). Recolour = `base + coverage/alpha * (theme - key)`, exact for flat fills and correct on antialiased edges. The glow token's rgba() form is parsed (alpha ignored). Pixel palette entries swap by exact colour. The scripts are not covered by `npm run typecheck` (they need the DOM and node types together).
- Overlays: body clips draw eyes and a resting mouth; overlay cells are small skin patches plus the feature, centred at a fixed offset from the face centre, and the bake records the face anchor (x, y, rotation) of every body frame so overlays follow breathing, bob and head tilt. Rotation is applied for Smooth only; Pixel rounds the position instead.
- Pixel: Smooth drawing at a quarter size (62x96 cell vs 248x384), heavier lines (x1.7), alpha threshold 128, nearest palette colour, 1 px ink outline (not for overlays). The player draws it at floor(height*dpr/96 + 0.15) device px per sprite px, so the figure can be a little smaller than the Smooth one at the same size setting. Anchors and faces are stored in Smooth px and divided per style.
- Not wired yet: `glitch`, `arrive`, `leave` clips (baked; the live glitch/zap passes still cover those), `sit` shows idle. Gaze no longer moves the eyes (fixed iris position), so the face does not follow the cursor any more.
- Size: strips + masks + manifest are 2.7 MB for both styles. Two bakes give byte-identical files (sha256 of all 52 files).
- Verified live in an isolated dev instance over CDP: the roaming Shard and the Mascot panel draw the sprite, the art style selector switches to Pixel immediately, worried clip recoloured in the violet theme. Not checked by hand: the pet window (hover/drag on the pixel hit area), the other 2 themes live (contact sheets only), CPU against phase 30.

## Phase 34 - Perch, dangle, nap, beam, dance (2026-11-23)
- Behaviour lives in main (`src/main/windows/companion.ts`) because main owns the pet window; the decisions are pure and tested (`shared/perch.ts`, `shared/toss.ts`, `shared/desktop.ts`). The pet renderer only plays clips: main sends `pet:pose` (a forced pose, or null) and the pose name is also the clip name.
- Window tracking: one PowerShell child (`src/main/desktop/`, same pattern as voice / PC notifications; no native module) runs `EnumWindows` + `DwmGetWindowAttribute` (extended frame bounds) and sets itself DPI-aware, so rects are physical pixels; main converts with `screen.screenToDipRect`. Rate: 1 Hz whenever the pet is visible, 4 Hz while perched, 10 Hz for 1.5 s after the perched window moved (so riding along is smooth; main also glides the window toward the seat). Output is only sent when the list changed. Skipped in the script: invisible, minimized, cloaked, tool / no-activate windows, windows without a title, the shell (taskbar, desktop), tiny windows, and the hub's own process id.
- Privacy: the host never reads window titles (only whether one exists, via `GetWindowTextLength`), process names or media titles. Window class names are compared in the script only to skip the shell and never leave it. Nothing is logged or stored; the parser drops unknown fields.
- Full-screen: if the top-most window covers a whole display (and is not merely maximized) the pet window hides, then returns.
- Media: `GlobalSystemMediaTransportControlsSessionManager` in the same host, playback status `Playing` only, polled every 2 s while dance is on. Dance is off in calm mode.
- Perch geometry: `petGeo` (feet and seat offsets in the pet window) and `PERCH_SEAT_FRAC` come from the rig (`PERCH_HIP`), so the clip's hip sits on the window edge. Edge candidates keep clear of the corner and of the title-bar buttons (36 px left, 160 px right), need free screen above (80 % of the figure) and a free stretch not covered by a window above. She holds on while the window moves fast (> 2000 px/s) and falls after 0.7 s of that; she falls when it closes / is minimized / covered, and zaps to the taskbar when it is maximized.
- Throw: velocity from the last 120 ms of cursor samples (clamped 3200 px/s), gravity 2600, light air drag, one bounce off screen edges, landing on window edges (free stretches) or the work-area bottom. A release without a throw still drops her to the nearest surface, so a drag always ends on a perch or the taskbar. Calm mode: speed capped at 520 and softened, no bounce, no tumble, pose stays standing.
- Clips (baked in Smooth + Pixel): `perch`, `perch_music`, `dangle`, `tossed`, `land`, `laydown`, `laydown_sleep`, `dance`; `arrive` / `leave` are now wired (pet show / hide). Tumble, lying and landing squash are whole-body transforms in the bake (`ClipSpec.xform`), with the face anchor transformed too. Not built as separate art: `perch_blink` / `perch_talk` (the overlays follow the face anchors of every body clip), `perch_glitch`, `perch_arrive` / `perch_leave` and facing-left art (the figure mirrors). Leaving `laydown_sleep` plays the existing `wake` clip (the sitting-sleep one), not a lying-to-standing clip. The zap reveal still uses the phase 30 effect; only show / hide use the baked beam.
- Nap: after N minutes (default 10, 1-120) of system idle time (`powerMonitor.getSystemIdleTime`), or after 2 minutes during the notification quiet hours, she lies down where she is (on a window edge the feet line sits on the edge); input for 2.5 s or a click wakes her. Settings (perch, nap + minutes, dance) are saved in the HUD localStorage like the other mascot settings and pushed to main (`pet:companion`).
- Verified live in an isolated dev instance over CDP with a scratch WinForms window: perched on its edge and rode along when it moved, hopped between spots, dropped (tossed, land) onto the taskbar, fell when the window closed, and lay down to sleep after the idle time. Not run live: a real mouse throw, waking by real input, media playing, 2 monitors with different DPI, CPU.

## Phase 35 - AI art pass, "Illustrated (beta)" (2026-11-23)
- Generator check: Gemini (gemini.google.com, owner's existing Google sign-in in Claude in Chrome; the built-in browser was not signed in). Free for this account, no paywall, trial or upgrade prompt seen. Image from a prompt: ~30 s to ~3 min; sheets are 3168x1344 / 4128x1024. It keeps the character from an attached reference image, but only one image per chat (a longer chat says "reached the image generation limit"), and without the image attached it invents another character. Failures seen: a generic "encountered an error", a content refusal for a lying-down prompt (standing nap works), smeared frames unless the prompt forbids motion blur/glitch. No other generator was needed.
- Character sheet `art-src/ai/shard-sheet-v2.jpg` chosen by the owner; raw sheets stay in gitignored `art-src/ai/`, only packed strips are committed (`resources/mascot/illustrated/`).
- Pack: `npm run pack:ai` (`scripts/pack-ai-art.ts`, helpers in tested `src/shared/aiart.ts`): border-connected chroma key (collar/boots survive), largest blob per cell, ONE scale for all frames (figure height of the Smooth idle) and alignment by axis + feet (or the perch ledge top on the seat line), tint mask from hue so theme recolor works, output at the Smooth cell size with exactly the clip's frame count (sheets are resampled from the frames listed in `use`, so the player and `frameAt` are unchanged). `--figures` replaces the Python cut for Volt/Nyx (`cut-ai-mascots.py` deleted).
- Style: `ArtStyle` gains `illustrated` (Smooth cell size). Clips not packed fall back to the Smooth strip (loaded from `smooth/`, flagged `fallback`). Illustrated clips run WITHOUT the drawn blink/mouth overlays (AI faces do not match them); a Smooth fallback clip keeps them. The setting only lists "illustrated (beta)" once idle, perch and sleep are packed (`illustratedReady`); a saved Illustrated choice without them renders Smooth.
- Packed so far: idle (clean frames 1, 4, 6 of 6, pingponged), perch, sleep (standing nap, head does not tilt). Not done: happy, wave, dangle and the rest (Smooth fallback), blink/talk for Illustrated, facing-left art.

## Phase 36 - More Illustrated clips + eyes-only gaze (2026-11-24)
- Gaze: `src/shared/aigaze.ts` (`extractEyes`, tested) runs in `pack:ai` on every packed body strip: finds the two cyan irises (eye-sized blobs level with each other), lifts them out of the body strip (sclera colour fill, 1 px grown, lash pixels kept) and writes `<clip>.iris.png` + `.iris.mask.png` (own tint mask, so themes recolor) + `.eyeclip.png` (eye opening) and `gaze.json` (per-frame eye box, null = closed / not found, those frames keep their drawn iris). `drawSprite` takes `look` from `SpriteMascot` and draws the iris shifted (3 px x, 2 px y at full look) through the eye-opening mask. Illustrated only; the body never turns. Borrowed-idle clips gaze too.
- Pack fixes needed by limb clips: x alignment by torso axis (`align: 'torso'`), figures that cross the source cell border are grown to the whole connected figure (`growBlob`), `ground: 'shared'` keeps hops (with `hop` factor, cells are only 384 px tall) and `mul` rescales sheets whose figure fills less of the sheet.
- Packed: walk, happy, wave, dance, think, surprised, worried (plus idle, perch, sleep). Front-facing AI walks and 8-frame prompts were poor (crossed legs, bodies turned 3/4 under a front face), so bad cells are dropped with : walk is a step-in-place from 3 clean cells, wave/surprised/think reuse their clean cells ping-ponged. 6-frame prompts with "head and body facing the viewer" came out much cleaner. Gemini: one chat per clip, at most 2 at a time (parallel requests gave generic errors / a lost prompt).
- Not packed (still borrowed-idle + clipMotion): dangle (the 'floats' sheet lost half the hair in keying and showed no real dangle) and stretch (smeared purple hair, crossed legs, white fringe on the hands), plus clips the owner did not list. Surprised and dangle-like big-eyed cells: iris detection only found the irises in 1/6 surprised frames, those frames keep their drawn eyes (no gaze).
- Verified: contact sheet of idle in 4 themes with the iris shifted left / right / up / down (recolors, stays in the eye); typecheck, 494 tests, build. NOT run live in Electron (spritePlayer gaze path, perch/hop alignment in the app, other clips in all 3 themes live).

## Phase 37c - Smooth / Pixel baked from Illustrated (2026-11-24)
- New `scripts/bake-styles.ts` (`npm run bake:styles`) + pure helpers `src/shared/bakeart.ts` (tested). Reads the packed `illustrated`, `illustrated-volt`, `illustrated-nyx` strips; writes `smooth-<char>/` (+ `.mask.png`), `pixel-<char>/` and `resources/mascot/baked.json` (clips + frame counts, cells, Pixel palette per character). Output is NEW dirs, so the app is unchanged until 37d wires them; the old code-drawn bake (`bake:mascot`, `smooth/`, `pixel/`) stays until 37e.
- Smooth keeps the 248x384 cell: magenta despill on the edge (Volt, Nyx only; Shard's real magenta stays), soft alpha rim, specks and neighbour-cell slivers dropped, tint mask recomputed from the cleaned pixels. Pixel cell 124x192 (div 2), per-character palette = ink + 27 median-cut colours with theme roles by hue, nearest colour (no dither), ink outline only where the edge is not already dark. Deterministic (verified by hash).
- Perch: free-floating gray ledge remnants (clear rows above and below) are erased. The flat skirt hem in Volt's and Nyx's perch frames is in the packed source, not the bake.
- Not fixed here (packed strips are frozen): Nyx's hair is still cut at the 248 px cell edge in sleep/wave/dance/think/perch; Volt/Nyx have no eyes-only gaze layer; baked strips carry no blink/mouth overlays or gaze layers (37d decides).

## Phase 37d: per-character art style, borrowed idle for missing clips
- Style (Illustrated / Smooth / Pixel) is stored per character; resource folders `illustrated[-char]`, `smooth-<char>`, `pixel-<char>`, clip lists, Pixel cell and palette come from `resources/mascot/baked.json`. Old `smooth/` and `pixel/` folders are no longer read (removed in 37e).
- Clips a character has no art for borrow the idle strip plus `clipMotion` in all styles (was Illustrated only). Blink/mouth overlays are gone (the baked art has none); Volt/Nyx picture drawing removed.

## Phase 37e: legacy code-drawn art path removed (2026-11-24)
- Deleted `resources/mascot/{smooth,pixel}/`, `manifest.json`, `art/drawShard.ts`, `art/{nyx,volt}.png` (unused stills), `scripts/bake-mascot.ts`, `scripts/mascot-sheet.ts`, `src/shared/pixelart.ts`, the `bake:mascot` / `sheet:mascot` scripts and `artConstants.test.ts`. Shard's Smooth/Pixel now come only from `bake:styles`.
- The player no longer reads a manifest: clip defs are `CLIP_SPECS` + `clipDef()` (anchor = `CELL.smooth.w * SHARD_AXIS_FRAC`, `CELL.smooth.h * GROUND`, the same numbers the old manifest held for every body clip). `ClipSpec` lost pose/expression/effect/xform/overlays/kind; blink, blink_glitch and mouth clips, `OVERLAY_*`, `STYLE_DIV`, `toStyle`, `CELL.pixel`/`CELL.illustrated`, `overlaysFor`, `SpriteManifest`, `FaceAnchor` are gone.
- `pack-ai-art.ts` used the old Smooth idle to scale figures: replaced by the constant `REF_IDLE = {top: 18, bottom: 379}` measured before deletion, so re-packs stay identical.
- `shared/rig.ts` (bones, keyframes) is kept: roam, pet and perch logic still use its poses and constants.
- Not done: Nyx hair clipping at the cell edge (needs a wider cell and a re-pack, not cheap).

## Phase 38: HUD redesign direction (2026-11-24)
- Owner chose a Jarvis structure with cyberpunk accents; boot sequence on every launch; scanlines acceptable; fonts left to us (Chakra Petch + IBM Plex Sans + JetBrains Mono, bundled locally for the CSP).
- The first palette (violet + mint on near-black, glow on everything) was rejected as generic "AI" styling. New default is Steel / Amber: steel linework, amber as the single signal colour, ice for running, red for failed. Other themes are different grounds (Oxide / Bone, Phosphor / Lime), not recolors. Theme ids are renamed with a stored-value migration.
- Dropped from the first proposal: numbered `SYS-03` tags (content is not a sequence) and all-caps tracked labels.
- Prompt box: 5 rows at rest, auto-grows to 12, drag to resize and remembered (was 2 rows).

## Phase 39: plan limits source (2026-11-24)
- The SDK has `rate_limit_event` (stable, sparse) and `query.usage_EXPERIMENTAL_MAY_CHANGE_DO_NOT_RELY_ON_THIS_API_YET` (full 5-hour / 7-day / per-model utilization + reset times, experimental). Plan: use both, feature-detect the experimental one, fall back to events. Only for claude.ai sign-in; API-key mode shows "does not apply". No throwaway session is spawned just to refresh; without a live session the cached snapshot is shown with its age.


## Phase 38a: foundation (2026-11-24)
- Fonts via devDependencies `@fontsource/*`, latin woff2 copied into `theme/fonts/` (8 files, `@font-face` in `themes.css`).
- Theme ids renamed; `shared/theme.ts` `migrateThemeId` maps old to new. The store schema still lists the old ids so a stored one loads; `migrateStoredTheme()` rewrites it on `theme:get`.
- Frame is pure CSS (`.frame`, also applied to `.panel`, `.grid-item`, `.project-card`, `.palette`, `.tasks-drawer`): outer element = edge colour, `::before` = inset-1px inner shape, both chamfered, so no Frame wrapper was needed for old class names. `Frame.tsx` is for new code. Old `--bg-panel/--glow/--grid` kept as derived aliases (mascot recolor and terminal read `--glow`).
- All `outline: none` removed; one global `:focus-visible` ring. Text 10-11.5px raised to 12px.

## Phase 38b (2026-11-24)
- Context meter in the chat status strip not built: the `result` event only carries `costUsd`, and the spec said to add no IPC. Needs a `contextTokens` field on `result` (phase 39 touches the same data).
- Session switcher: Ctrl+N (new session in the active chat's project) and Ctrl+J (toggle popover) are handled in `App.tsx` only while a chat tab is active, so terminals and the project page keep their keys. Ctrl+J reaches the popover through a window event. "+" tab button and Ctrl+N from Home/browser open `ProjectPicker`.
- A past session that is already open in a tab is listed once, under "Open now" (matched by `chat.sessionId`); it switches instead of duplicating. List logic in `hud/switcherList.ts` (not `sessionSwitcher.ts`: Windows treats it as the same file as `SessionSwitcher.tsx`).
- Tool readouts parse the pretty-printed (possibly truncated) tool input in `hud/toolReadout.ts`; diff counts are line counts of Edit/MultiEdit/Write strings, not a real diff.

## Phase 38c (2026-11-24)
- Home projects page = header band (`HomeBand`, `Frame live`) + two columns (project grid, `HomeAside`: mascot on a static ring motif with its speech line, then the top 5 report items by urgency). All data comes from existing sources: `useTasks`, `stats.get`, `projects.gitInfo`, `sessions.list`, `report.get`. Cards load git/stats/sessions through one 3-at-a-time limiter (`limiter.ts`) so many projects do not spawn many git calls at once. Pure text/number logic is in `hud/homeBrief.ts`.
- Card state is one chip with a word (Needs you / Failed / Running / Idle N days) next to the status light, never colour alone. Card actions are now Open session (primary) and Page; Resume, Hide, Remove stay as small buttons. Old test ids (`card-waiting`, `card-session-running`, `running-scripts`) are kept.
- Boot sequence: `data-motion="calm|full"` on `<html>` (`useMotion`): calm when the mascot calm setting is on or `prefers-reduced-motion`. Boot plays once per window open (module flag), never in calm, never on a `--startup` launch. The HUD window gets `additionalArguments: ['--hub-startup']` and the preload exposes `hub.launch.startup` (read from `process.argv`, not an IPC channel). Pet and quick windows do not mount `App`, so they never boot. Duration scales with the theme `--reveal` (Steel 1, Oxide 0.8, Phosphor 1.3).
- Alert glitch: `useAlertGlitch` watches the task list for a new `waiting` or `failed` task (keyed by id + since + state), skips what already exists in the first 1.5 s after mount, and asks a dedicated `ReactionGate` (`alert-glitch`, 4 s cooldown, important, level follows the mascot reaction level). The glitch is an overlay with two split-colour borders (opacity/transform only), not the canvas glitch engine, which only paints the mascot.
- Toasts: the hub has no in-app toast component (task/report/briefing toasts are native Windows notifications), so "toasts use Frame" had nothing to restyle.
- Scanlines (`--scan`) are a static `.hud::after` overlay, 0 in Steel. Chamfer `--c` was already per theme from 38a.

## Phase 39: plan limits (2026-11-24)
- `src/shared/limits.ts` holds types, reducers and formatters; `src/main/limits/service.ts` (`LimitsService`) keeps one snapshot cached in `limits.json` (numbers and times only). The experimental `usage_EXPERIMENTAL_...` call is feature-detected in `SessionManager.readUsage()` and runs on the idle tab (else any tab) with `skipBehaviors: true`; on failure the service logs one warning and runs on `rate_limit_event`s alone (snapshot marked `partial`).
- Refresh: on turn end, every 5 min while the HUD is visible and a session is open, and via the Usage Refresh button; one call per 60 s. No session = no call (never spawns a process just for this).
- `rate_limit_event.utilization` is scaled x100 when <= 1 (unit not documented in the typings; re-check live). `resetsAt` from events is epoch seconds; the usage call gives ISO strings.
- A window whose reset time has passed reads 0% until the next update. Optional extras (mascot remark at 90%, tray line) NOT built; ask the owner first.

## Post phase 39: mascot fixes (2026-11-24)
- Shard's Smooth/Pixel had white eyes because her irises live in a separate gaze layer drawn live only in Illustrated. `bake-styles.ts` now paints `<clip>.iris.png` (clipped by `eyeclip`) into the strips at look 0 before baking.
- Shard walk used 2 of 8 source frames (one leg skipping); it now uses the real alternating cycle (source cell 5, the turned body, skipped). Happy: removed the mismatched-scale frames and the closed-eye frames are excluded from iris extraction (`noEyes`), which had taken hair tips for eyes and left a white patch.
- Shard perch: the gray ledge bar was never removed (bars are per cell, `removeLedge` wanted one bar across the sheet); fixed with a per-cell rule + bake speckle clear. Perch scaled x0.82 like Volt/Nyx.
- Hologram backdrop (particles, rings, scanlines, Home ring motif) is now a Mascot-panel toggle, OFF by default (`holoSetting.ts`).
- Roam perches need head room: `perchesFrom(..., figH)` drops perches with feet nearer the window top than the figure is tall (the tab bar made her head disappear). The pet window already had this check (`shared/perch.ts`).
- Voices: only Zira (female) and David are installed for System.Speech. Each character gets an SSML profile (`VOICE_PROFILES`: pitch/rate/volume, preferred voice names with female fallback); the character is a typed IPC param, whitelisted in main. Extra female SAPI voices installed later are picked automatically. OneCore voices (Hazel, Susan from Settings) are NOT visible to System.Speech. No online TTS (would send reply text out).
- Not fixed: Nyx wave/think frames still show neighbour-hair slivers and a flat hair cut (the source sheets overlap hair between figures; needs regenerating with wide gaps). Volt/Nyx walk still lifts mostly one leg. Needs new Gemini sheets, which cannot be made from here.
- New Gemini sheets (2026-11-24): Volt walk and Nyx walk are 8-frame alternating-leg cycles (all 8 cells used); Nyx wave and think are 3-frame sheets used as 0,1,2,1 because Gemini ignored the wide-gap request with 6 figures (neighbour hair overlapped in 2 tries); old files kept as `*.old.jpg`.
- Packed with `pack:ai --char=volt|nyx` and re-baked; strips viewed (legs alternate, no neighbour slivers in wave/think). Not run live; Shard happy not regenerated; Nyx walk frame 1 hair edge slightly flat.
- Update: new Gemini sheets generated (Volt walk, Nyx walk/wave/think with wide gaps; old ones kept as `*.old.jpg`), repacked with all cells in order. Contact sheets show alternating-leg walks and no neighbour-hair slivers. Walks are partly 3/4 view; Nyx walk frames vary slightly in width.

## Ponytail audit fixes (2026-11-24)
- Bash prefix always-allow rules (`x:*`) do not cover commands containing shell operators (`& | ; < > $( `` newline).
- A bare Edit/Write/MultiEdit/NotebookEdit rule means "inside this project": `ruleMatches` checks the resolved path against the tab folder, and such rules are never passed to the SDK (`allowedTools`, session update), which would read them as "everywhere". Old stored bare rules are thereby narrowed automatically.
- Folder trust (`trust.json`, per `pathKey`): untrusted folders open with `settingSources: ['user']`. Default: ask once per folder, so every existing folder is untrusted until the button is pressed. Trust applies to new tabs only (settings are fixed when a query starts).
- Stats events are buffered in memory (flush every 5 s, on `list()`, on before-quit); a crash can lose up to 5 s of log.

## Phase 40: Live2D style (2026-11-25)
- `live2d` is a fourth choice for Shard and Volt (`MascotStyle`); `ArtStyle` and the strip code are unchanged. The model is rendered offscreen and blitted into the mascot canvas, so zap, glitch, mirroring and pet geometry keep working.
- CSP is unchanged: `@pixi/unsafe-eval` instead of `unsafe-eval`. Sandbox and contextIsolation are unchanged.
- Cubism Core is tracked in git and bundled (user decision; private repo). Review Live2D's licence before anything goes public.
- One WebGL renderer per window: pixi-live2d-display's shader singleton fails ("object does not belong to this context") with two.
- Illustrated is drawn when Core, a model or WebGL is missing, and for seated / lying / sleeping clips that have art.

## Phases 41-48 plan: Live2D poses (2026-11-25)
- 2026-11-25 — Shard first (41-44), then Volt (45-48). — User's order.
- 2026-11-25 — Stay on Cubism FREE. — PRO is a paid purchase.
- 2026-11-25 — Perch is a second, seated model per character. — Each rig stays under the FREE caps.
- 2026-11-25 — Shard walks with a second, 3/4 model (mirrored by `facing`), not a front-view step. — User's choice in phase 42: a real stride. The model-per-pose loader moved from phase 43 into 42.
- 2026-11-26 — The walk rig has no separate hair or iris layers, so ParamHair* and ParamEyeBall* are not keyed on it. — The head is one layer; gaze and hair springs still work on the standing model.
- 2026-11-26 — Walking swings the legs at 0.65, running at 1.0 (`WALK_SWING`). — One swing slid the feet: running covers 2.5x the ground with 1.7x the strides. Matches roam size medium.
- Walking defaulted to a front-view step before that choice. Lying defaults to tilting an existing model, because there is no lying art; confirmed with the user in phase 44.

## Phase 43: Shard Live2D perch (2026-11-26)
- A second, seated model (`shard-sit`) from the `ai-perch.jpg` art, with the same minimal rig method as the walk model.
- The media host only reports that something is playing, so `perch_music` moves at a fixed tempo (`BEAT_HZ` 1.7).
- Seated size is 0.79 of the canvas, the most that fits below `PERCH_SEAT_FRAC`. The seat line is unchanged, so Volt,
  the strips and the pet window geometry are not affected; the cost is a head about a fifth smaller than standing.
