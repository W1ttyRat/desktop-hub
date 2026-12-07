# Decisions

Only decisions that still constrain the code, grouped by topic, each with its why. Search for the topic; don't read it
all. Older detail: `git log -p docs/DECISIONS.md`.

## SDK and packaging
- Engine: Claude Agent SDK in main, one streaming-input `query()` per tab (follow-ups, `interrupt()`,
  `setPermissionMode()`, `canUseTool` need it).
- `query()` spawns a native `claude.exe` (~370 MB) from `@anthropic-ai/claude-agent-sdk-win32-x64` (no Node, no
  `ELECTRON_RUN_AS_NODE`): `asarUnpack` it and always pass `pathToClaudeCodeExecutable` (`claude/sdkPaths.ts`).
- `query({ env })` REPLACES the child env: always build it from `process.env`.
- Main is ESM (SDK and electron-store are ESM-only); preload is CJS because `sandbox: true` requires it.
- node-pty uses N-API prebuilds (`npmRebuild: false`) and is in `asarUnpack`.
- electron-builder: `signAndEditExecutable: false` (no cert); caches in project `.cache/` (`scripts/build.mjs`).

## Live checks
- Use an isolated dev instance (`--user-data-dir` on a scratch copy of userData) driven over CDP; leave the user's
  running instance and real data alone.
- Stopping `npm run dev` from a tool leaves `electron.exe` children holding the single-instance lock; kill them before
  launching the packaged app.
- Permission tests need a Bash command the user's global settings don't auto-allow (`echo` is allowed).
- Pet drag moves a fixed-size window with `setBounds` from cursor deltas (mixed-DPI resizes are buggy).

## Auth and security
- Modes: (a) API key in `safeStorage`; (b) this machine's Claude Code login, available in every build (one build script, no compile-time
  flag; was `ALLOW_LOCAL_LOGIN` until #66). Mode (b) strips `ANTHROPIC_API_KEY` / `AUTH_TOKEN`.
- An invalid env key can silently fall back to a stored login (the isolated `CLAUDE_CONFIG_DIR` of the old public
  build is gone). `apiKeySource` doesn't prove which credential was used.
- Phone alerts: ntfy.sh behind `PhoneSink`. The topic is the secret (`safeStorage`, write-only over IPC, scrubbed from
  errors). Messages never carry paths or tool input.
- Browser tab: main-owned `WebContentsView` (not `<webview>`), own partition, sandbox, no preload, permissions denied,
  `http(s)` only; hidden while the palette or tasks drawer is open (a native view paints on top).
- Markdown: `marked` with raw HTML escaped, then `DOMPurify`.

## Permissions and sessions
- Presets (Lockdown, Guarded default, Trusted, Full) are a mode plus, for Lockdown only, a tool allow-list
  (`shared/projects/permissionPresets.ts`). The deny is a `PreToolUse` hook: it applies in every mode, beats allow
  rules and follows mid-session switches, unlike `disallowedTools`. A hand-picked other mode lifts it and shows
  "Custom", as does a new "Always allow" (never while the deny holds). Picking a preset resets only the label:
  "Always allow" rules still apply. The project default lives in `permissions.json`; a session override is not
  saved, so a resumed session gets the project default.
- Sessions start in the preset's mode with `allowDangerouslySkipPermissions: true` so the HUD can switch to bypass later
  (confirm + banner). The CLI may change mode itself: follow `system/status.permissionMode`.
- "Always allow" rules live in the hub's `permissions.json` per project, never in the repo. From CLI suggestions keep
  only `addRules` + `allow`, returned with `destination: 'session'`.
- Bash prefix rules (`x:*`) never match commands with shell operators. A bare Edit / Write rule means "inside this
  project" and is never passed to the SDK (which reads it as everywhere).
- Folder trust (`trust.json`): untrusted folders load only `settingSources: ['user']`; applies to new tabs.
- With streaming input, `system/init` arrives only after the first user message; commands and models come from
  `query.initializationResult()`.
- Resume needs the same `cwd`; the session index rejects another folder. Tabs don't survive a restart.
- Rewind goes back to before the chosen message and puts its text in the composer. The chat is cut in the same
  session (`resumeSessionAt`), not with `forkSession`: a fork has no file checkpoints. Until the next send the
  transcript is uncut, so the index stores `resumeAt` and the last entry (`resumeTail`); if that entry has changed
  on resume (continued in a terminal), the cut is dropped. Cutting before the first message starts a new session.
- "Files changed" card after each turn (`main/claude/turnChanges.ts`): the PreToolUse hook snapshots the bytes of a file
  before Edit / Write / MultiEdit / NotebookEdit touches it (first snapshot of the turn wins, 1 MB cap); at the result
  the snapshots are diffed against the files on disk (net change, not git, so earlier uncommitted work is not shown and
  non-repos work). "Revert this file" writes the snapshot back (or deletes a created file) only if the file is still as
  the turn left it; it is not git restore or the rewind checkpoint, which would also undo earlier work. Shell commands
  are not tracked. Cards are live only: a resumed chat has none, and the last 20 turns stay revertable. Only the HUD
  gets the diffs.
- Chat images (`shared/chat/images.ts`) cross IPC as bytes; main takes the type from the magic numbers. The renderer
  downscales to a 2000 px longest side and 3.75 MB (5 MB as base64), PNG first so screenshot text stays sharp; a
  re-encoded GIF keeps one frame. At most 8 per message and 15 MB in total (the API caps a request at 32 MB).
  A voice prompt takes the waiting images along. Only the HUD gets image data in session events. The hub stores no image data: history reads the transcript.
- Interrupt is not a failure (`classifyResult` returns "Stopped").
- Custom session names live in `session-org.json`; never overwrite the index `title` (resume reads it).
- Worktrees are opt-in per session ("New branch", setting for default). The session stays filed under the project
  (permissions, trust, index, usage); only the SDK `cwd`, terminal and Git panel use the worktree. The base branch is in
  git config (`branch.<name>.hubBase`) so crash leftovers can be merged or removed. Conflicting merges are aborted and
  files listed; branches are deleted only when git sees them merged. Resuming a removed worktree opens history only;
  removal asks first if ignored files would be lost (dependency and build folders excluded).

## Outside sessions
- Read `~/.claude/projects` logs read-only (`fs.watch` + 2 s poll, only lines newer than the watcher); the format is
  internal, so unknown lines are ignored. They move the mascot, task list and tray, with no toasts, phone alerts or
  stats (their own app notifies). A silent task is dropped after 11 min running, 60 waiting, 30 done.
- The only hook is `PermissionRequest`, only in user-level `~/.claude/settings.json`, never a repo's `.claude/`: exec
  form (`powershell.exe` + `args`), a userData script writes to a named pipe (one per userData), prints nothing, exits
  0. Approval gives no event, so "waiting" lasts until a logged tool result; no tool use id is given, so match by tool
  name and input. The hub's own sessions are skipped (`DESKTOP_HUB_SESSION`, session ids); one-shots write no logs.

## Projects, data, main process
- Project root is `%USERPROFILE%\Documents`, not `app.getPath('documents')` (redirected to OneDrive on this PC). The
  scanner reads one level; chokidar `depth: 0`.
- Hub data lives in userData JSON files, sanitized in main. Nothing is written into project folders.
- Main only accepts project paths the scanner lists. Saved command text is read from main's store by id.
- Saved commands run in `powershell -NoExit` with the text in `HUB_CMD`; a hidden OSC marker reports the exit code.
- Git: `execFile` with `--` before paths, `GIT_TERMINAL_PROMPT=0`, pull `--ff-only`, force push `--force-with-lease`;
  destructive actions confirm inline. Pass ISO dates to `--since`.
- Project list order is applied in main (shared by grid, picker, palette, quick window). Git activity is cached in
  `projects.json`: the list never waits for git; never-read activity counts as active; while the pointer is on the grid
  only background updates are held back.
- Windows features without native modules use one PowerShell child each (voice, notifications, desktop windows).
- Quick-prompt hotkey defaults to Ctrl+Alt+H (Ctrl+Alt+Space is taken on this PC). Toasts only when HUD is unfocused.
- Taskbar signals: the overlay uses the tray badge colour; the indeterminate bar is for running sessions only (a dev
  server script would keep it moving). Flashing is for hub sessions only (waiting, finished, failed), has its own switch
  and ignores quiet hours. State is re-applied when the HUD is shown again.
- Morning briefing and attention report make no Claude call. `lastRun` is owned by main and always stamped.

## Privacy
- PC notifications: read only app id and toast id. The report reads titles and text only with an explicit switch, and
  never writes them to disk or sends them to Claude.
- Desktop host never reads window titles, process names or media titles. The one approved exception: the playing app's
  id, to count known browsers as video; the id never leaves the host. (So browser music shows the watch pose; VLC
  reports no media session.)
- Event log `stats.json` stores only `{t, kind, project}`, kinds whitelisted, buffered (a crash can lose 5 s).
- The roaming mascot's watcher is in memory only; no screenshots or input logging.

## Usage and plan limits
- Usage comes from the result's `modelUsage` (cumulative per query): add only the increase, per session, day and model.
  Cost is an SDK estimate.
- Stats day buckets use calendar arithmetic, never `86400000` ms (DST).
- Plan limits: `rate_limit_event` plus the experimental usage call (feature-detected, re-check after SDK bumps).
  claude.ai login only; never spawn a process just to refresh.

## UI
- Own snap grid (`shared/ui/layout.ts`, 24 columns, 14 px rows) and SVG chart kit; no layout, chart or DnD libraries.
  Layouts are marked `v: 2`; anything else is doubled on load.
- Themes: `steel-amber` (default), `oxide-bone`, `phosphor-lime`; old ids migrate. They differ by ground, not just hue;
  amber is the default's one signal colour. Rejected: glow-everything violet / mint, numbered section tags, all-caps
  tracked labels. State is never shown by colour alone. Fonts are bundled (CSP).
- Accent override replaces `--secondary` (`--accent`), lightened to 4.5:1 contrast on `--panel2`.
- UI scale is the HUD zoom factor (`hud.css` keeps px); embedded browser bounds are multiplied by it in main. Zoom keys
  are caught with `before-input-event` (also blocks default zoom). Packaged pages zoom per file; in dev all windows may
  zoom together.
- HUD bounds are tracked by hand: `getNormalBounds()` is wrong across scalings; ignore changes of 3 px or less.
- Shell layout is one object in `layouts.json`: sizes are `--sz-*` variables capped by CSS, so saved sizes never need
  rewriting. "Reset layout" clears it, panel pages and prompt height, keeps presets; appearance has its own reset.
- The projects page is a panel grid. Both Home pages offer every panel (extras start hidden); presets are per page. An
  urgent card state stays visible with the status field off.
- Home subpages use `SubPage` + `SectionCard` and `renderer/src/ui/` controls. The Mascot page has three switchable
  designs; each setting is written once as a card (`mascot/page/cards.tsx`) that layouts only place.
- `hud/sessions/switcherList.ts` is named so because `sessionSwitcher.ts` clashes with `SessionSwitcher.tsx` on Windows.
- Break timer: the HUD's director owns offer / countdown; the pet only shows it and returns button presses. Main times
  the end and wakes the HUD, because minimized timers are slowed (`backgroundThrottling` stays on: roaming relies on
  page hidden). It is its own card, so it works with bubbles off.

## Voice
- Natural voices: Kokoro v1.0 full precision via `sherpa-onnx-node` **pinned to 1.13.8** (2.x drops words outside its
  lexicon and can't run Piper). int8 was slower than playback; more threads didn't help. Windows speech is the fallback.
- Speech to text: Parakeet TDT 0.6b v2 int8 (English; v3 adds Estonian if ever wanted) plus a gigaspeech wake-word
  model, one download. `System.Speech` is used until installed, and after a Parakeet failure until restart.
- For Parakeet and wake word the HUD renderer records (AudioWorklet, 16 kHz) and sends samples to main; the Windows
  fallback records in main. Audio never touches disk. Each model runs in its own utility process.
- Wake word "Hey <character>": off by default, only while the HUD process runs. Phrases are hand-stored BPE tokens (Nyx
  also "Nix" / "Nicks"); a loudness check ends the sentence. Text goes to the open session, else the last one; the mic
  is ignored while the mascot speaks or during hold to talk.
- Rejected: Piper (GPL-3 engine, mixed voice licences, clean voices are real readers'), Web Speech API,
  `speechSynthesis`, Whisper / cloud STT. OneCore voices are invisible to `System.Speech`.
- **Open before public release:** weights and npm package say Apache-2.0, but 1.13.8 very likely links espeak-ng
  (GPL-3, unverified) and ships `espeak-ng-data`. The Kokoro card doesn't say whether voices model real people.
- Offline voices stay Kokoro placeholders (Shard `af_kore`, Volt `af_bella`, Nyx `af_heart`). Local CPU models were
  compared for issue 18 (Kokoro, Piper libritts_r, Pocket-TTS, ZipVoice, NeuTTS Air) and all sounded too flat; the ones
  that carry emotion need a GPU.
- Cloud voice (optional, off by default): Fish Audio free model `s2.1-pro-free`, the user's own key in `safeStorage`
  (`encryptedFishKey`, never sent to the renderer). Each reply chunk is sent to Fish Audio, so it is online and third
  party; it falls back to Kokoro, then Windows speech. Built-in choices per character are `CLOUD_PRESETS` in
  `src/shared/voice/cloud.ts` (community library voices picked by the user; labels are neutral on purpose). The user can
  switch voice per character, add a voice by Fish id or link, or upload a recording (created as a private Fish voice).
  The mouth follows loudness, like Kokoro. Each line gets a per-character `[style]` tag; Fish reads `[tags]` in the text.
- **Open before public release:** the preset voices are community uploads on Fish Audio and some are named after
  existing characters. The user chose them knowingly, dropping the issue's "no existing characters" rule; their rights
  and Fish's terms are unchecked. Swap them for original voices (Fish Voice Design needs paid credit) if that matters.
- Voice model (350 MB) is downloaded on request to `userData/voice-models`, size and SHA-256 checked, unpacked with
  Windows `tar.exe`; not bundled or in git. Runtime adds about 300 MB to the installer.
- Synthesis runs in a utility process (stops after 5 idle min), chunked with one chunk lookahead; the PowerShell host
  plays WAVs; the mouth follows loudness (Kokoro has no visemes). `System.Speech` gives visemes; its mic stays in main
  and text is passed only as base64.

## Mascot and art
- Shard, Volt, Nyx are original. Only the sprite technique was inspired by github.com/lachydotmcg/capri-desktop; its
  code and art are PolyForm Noncommercial (character is fan art): copy nothing.
- Pipeline: Gemini sheets (gitignored `art-src/ai/`) -> `pack:ai` -> `bake:styles`. Commit only packed / baked strips;
  re-packs must stay deterministic. Clips without art borrow idle plus `clipMotion`. Eyes-only gaze is Shard only.
- Art style is stored per character. No hologram backdrop (removed).
- Zap is the default travel (smooth walking is a setting); calm mode caps flashes at ~3 per second.
- Desktop behaviour (perch, toss, nap, dance) is decided in main by pure `shared/` code; the pet only plays clips.
  Watching video reuses idle / perch clips plus a drawn screen and gaze. Media is polled while the app is open; playing
  video holds off the nap; "stay during full-screen video" keeps the pet only while video plays. Walking beats `dance`.
- Fresh persona lines are opt-in (tokens) and prefetched (a one-shot takes ~5 s).
- Mascot size is a px height per place (`mascot.sizes`): 160-480 panel, 80-280 roaming, 140-480 pet (drawn strips are
  384 px). The canvas follows DPI changes (`useDpr`) and is 20% wider per side (`CANVAS_BLEED`) with negative margins.
  `petPosition` stores the window edge so a resize keeps the feet (no edge saved = old 360 px window). The preferred
  monitor limits appear / stroll / hop, not drag. Lock stops drag, stroll and perch; perch needs "always on top".
- Test animations override inputs only (`@shared/mascot/testAnim`); Live2D motion state is kept per controller. A pet test
  pauses the pet's behaviour until it is shown or hidden.
- Moods are timed gestures (`shared/mascot/mood.ts`) added on Live2D parameters within rig limits; strips get only effects.
  Quiet follows the app's calm switch, not Windows reduced-motion (on on this PC, would hide effects).
- Signature effects are drawn in code over any style, anchored on the figure, in fixed art colours (not theme), with an
  off switch; still in calm mode. Live2D finds Nyx's halo as the highest art mesh.
- Bond is per character in localStorage, -8 a day after a day unused; pats earn once per 30 s, only a win against the
  mascot adds from games. Mischief reads no keys: it needs 3 s without input (and under 90 s, so someone is there). The
  desktop host moves cursor / windows only on command and releases the cursor if the user moves it.
- Chess: chess.js + lite single-threaded Stockfish.js (~2 MB, no COOP/COEP). `stockfish` is a devDependency so only two
  files are bundled; the .wasm URL goes in the script's URL hash. GPL-3: licence text ships, distribution needs the
  source offer. Easy = skill 0 depth 1, medium = 6 / 6, hard = full for 1 s. "Good move" uses material and double
  threats, no engine analysis.
- Rejected: Rive (free export watermark).

## Licence
- The project is GPL-3.0-or-later (`LICENSE`, `package.json`). Stockfish.js is GPL-3.0 and bundled, so the combined app
  must be GPL-3.0 anyway; espeak-ng (GPL-3) points the same way. Public source here is the Stockfish source offer, and
  its licence text already ships in the installer.
- Mascot art is not licensed by the GPL grant (README says so).
- Still blocks going public: Cubism Core is proprietary and not GPL-compatible (see "Live2D"). Issue 26 does not
  resolve that.

## Live2D
- A per-character style, rendered offscreen and blitted into the mascot canvas so zap, glitch and pet geometry work.
  Illustrated is the fallback. One WebGL renderer per window (Cubism shader singleton).
- CSP unchanged: `@pixi/unsafe-eval` instead of `unsafe-eval`.
- Cubism Core is tracked in git (user decision, private repo; briefly untracked in PR #38), so Live2D works in any
  clone. Core 5.1.0.
- Going public with it is not OK as read from the Live2D Proprietary Software License Agreement (v2.1, checked
  2026-11-30; not legal advice): redistribution is allowed only as part of derivative works (art. 5), and not under a
  non-Live2D licence (art. 5.3.2, 6.8).
  Giving others a build with Core also brings terms (art. 2 publication licence and exemptions, art. 5).
- Stay on Cubism FREE; walk and seated rigs are separate models to fit the caps, without separate hair / iris layers.
- Physics is damped springs in code, not `physics3.json` (pixi-live2d-display evaluates it too early).
- Walking uses a mirrored 3/4 model (user's choice: real stride). Leg swing walk / run: Shard 0.65 / 1.0, Volt 0.55 /
  0.85, Nyx 0.64 / 0.98. Without a walking model a character walks with the standing one.
- Seated height: Shard 0.79 of canvas (limit below `PERCH_SEAT_FRAC`), Volt 0.74 (legs foreshortened: thighs 0.5, shins
  0.74), Nyx 0.847 = standing head size (thighs 0.55, shins 0.8; sleeves stay in torso, hidden twin tails rebuilt).
  `perch_music` is 1.7 beats per second. Without a seated model, perch uses the Illustrated strip.
- Lying is the standing model turned flat in code (a slumped seated model didn't read as lying). The strip only stands
  in for a seated model that isn't ready.
- Volt's split leftovers are removed from the exported texture by script (no re-split or re-rig).
- Nyx: halo is its own floating layer drawn by `split_nyx.py`, not in the generated art; hair-tip pixel effect dropped
  (breaks the cutout); standing art is on green (magenta is too close to her purples), front view 3:4 (1792x2400).
- Nyx walk comes from older `nyx-sheet.jpg`: `split_nyx_walk.py` drops halo and loose squares, redraws hair tips, blurs
  the pixel grid, draws the halo, and swings the ponytail 10 degrees in (wider shrank her ~23%).
- `art-src/` is fully local and untracked; the split scripts are tracked in `scripts/art/`. The standalone rig-preview
  apps are no longer tracked (the hub and model making don't use them; they stay in git history).
- The removed `volt-pet/` and `shard-pet/` files may stay in history: they are own code, own model exports and
  npm lock files. Their ignored `vendor/` folder (Cubism Core) and `node_modules/` were never committed.

## Character packs
- A pack is data only: an allow-list of file types, referenced files only are copied, nothing is executed. The persona is
  untrusted text, used only in the tool-less one-turn speech call.
- Packs are Live2D only (strips need the art pipeline). Built-ins stay in the bundle; export writes the same files.
- Model bytes go to the renderer over IPC and become blob URLs (CSP adds `blob:` to `img-src` and `connect-src`);
  rejected: a custom protocol. Zip handling is `fflate`.
- A wake phrase needs the spotter's token lines, which the hub cannot make from a name, so a pack brings its own or has
  none. A renamed copy keeps the old phrase.

## Workflow
- No GitHub wiki, no code-graph tool (Graphify) and no automatic Copilot review: a wiki saves no reading and can't
  change with code; search and `vitest related` cover a ~400-file repo (2026-11-30).

## First-run setup
- `firstRunDone` is stored without a default; the first settings read decides it: an install with a saved sign-in or
  window state counts as done (no setup after an upgrade), a fresh one does not. Reopened from Home > Link status
  (sets it false). Skip is allowed on every step; a skipped sign-in lands on the normal sign-in screen afterwards.

## Repository rules
- Ruleset `main` (active, no bypass): pull request required (0 approvals, solo project), required check `check`,
  force pushes and deletion blocked. CI no longer uses `paths-ignore`: the `check` job always runs and skips its steps
  for Markdown-only PRs, so the required check reports and those PRs can merge (2026-12-01).
- Squash merge only; head branches deleted on merge. Wiki and Projects off.
- Actions: default `GITHUB_TOKEN` is read-only and cannot approve PRs.
- Dependabot alerts on. The repo is public (2026-12-01): secret scanning, push protection and private vulnerability
  reporting are on. Workflows from all outside contributors need approval before they run.
- Actions abuse limits: only GitHub-owned actions are allowed, the CI job has a 10 minute timeout, a concurrency group
  cancels older runs of the same PR, the token is read-only and there are no secrets in CI, so fork PRs cannot reach any.
- `SECURITY.md` and a PR template are added. No `CONTRIBUTING.md` or issue templates: a personal project that does not
  take outside contributions yet.
- Mascot frame cap uses an accumulator (`FrameLimiter`, `src/shared/mascot/frameLimiter.ts`) that keeps leftover time and
  drops gaps over two steps, so 30 fps stays 30 at 60, 75 and 144 Hz (the old "gap minus 2 ms" rule gave about 28.8 and
  25 fps at 144 and 75 Hz). Blinking is owned by `Live2dMotion`: random blinks (15% doubled), a blink on a large gaze
  shift, and the `blink` trigger counter. `idleLife.ts` no longer schedules blinks; sprite strips never used them.
- The walking and desktop mascot stays at 30 fps by default; Mascot page, Look card has "Smoother movement (60 fps)"
  (`mascot.smooth60` in localStorage, shared by the HUD and pet windows, read live through `petFps()`). Measured in the
  dev app at 60 Hz: uncapped 60 fps cost about 34% of a core for the whole app against about 23% at 30 fps.
- The app's git calls disable `core.fsmonitor` and diffs disable external diff and textconv commands. Accepted limit:
  clean/smudge filters from a repo's own config can still run, as there is no single off switch and Git LFS needs them.
- `tar` is forced to 8 by an npm override (security alerts; electron-builder still asks for 7). Accepted limit:
  `node-gyp` 12 pipes the Node headers download into `tar.extract()`, which tar 8 no longer supports, so a native
  source rebuild that needs headers fails. Builds are unaffected (`npmRebuild: false`, `node-pty` ships prebuilds).
  Drop the override once `app-builder-lib` and `node-gyp` depend on tar 8.
- The mascot follows only its own calm mode, not Windows reduced motion (user's choice, #49): Windows can report
  reduced motion without the user wanting a still mascot, which hid every arm gesture.
