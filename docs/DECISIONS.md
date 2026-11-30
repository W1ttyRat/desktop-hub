# Decisions log

Only decisions that still constrain the code. Grouped by topic; add new ones under their topic, with the why.
The full per-phase history is in git (`git log -p docs/DECISIONS.md`).

## SDK and packaging
- Engine: `@anthropic-ai/claude-agent-sdk` in main, one streaming-input `query()` per tab (needed for follow-ups,
  `interrupt()`, `setPermissionMode()`, `canUseTool`).
- `query()` spawns a native `claude.exe` (~370 MB) from the optional dep `@anthropic-ai/claude-agent-sdk-win32-x64`;
  no Node, so no `ELECTRON_RUN_AS_NODE`. `asarUnpack` that package and always pass `pathToClaudeCodeExecutable`
  (`src/main/claude/sdkPaths.ts`). Checked with SDK 0.3.330, Electron 45.
- `query({ env })` REPLACES the child env: always build it from `process.env`.
- Main is ESM (SDK and electron-store 12 are ESM-only); preload is CJS because `sandbox: true` requires it.
- node-pty uses its N-API prebuilds (no rebuild, `npmRebuild: false`); `node_modules/node-pty/**` is in `asarUnpack`.
- electron-builder: `signAndEditExecutable: false` (no cert); caches in the project `.cache/` (`scripts/build.mjs`).

## Live checks
- Use an isolated dev instance (`--user-data-dir` on a scratch copy of userData), driven over CDP; leave the user's
  running instance and real data alone.
- Stopping `npm run dev` from a tool leaves `electron.exe` children holding the single-instance lock; kill them before
  launching the packaged app.
- Permission tests need a Bash command that the user's global settings do not auto-allow (`echo` is allowed).
- Pet drag moves a fixed-size window with `setBounds` from cursor deltas (mixed-DPI resizes are buggy).

## Auth and security
- Two modes: (a) API key in `safeStorage`; (b) this machine's Claude Code login, personal only, behind compile-time
  `ALLOW_LOCAL_LOGIN` (on for `dev` and `build:personal`), because SDK terms forbid third-party claude.ai login.
  When off, the UI is not bundled and main rejects mode (b). Mode (b) strips `ANTHROPIC_API_KEY` / `AUTH_TOKEN`.
- An invalid env key silently falls back to a stored claude.ai login. So the public build sets `CLAUDE_CONFIG_DIR` to
  `<userData>/claude-config` in mode (a) (cost: user-level settings are not read). The personal build keeps the shared
  dir. `apiKeySource` on init is not proof of which credential authenticated.
- Phone alerts use ntfy.sh behind `PhoneSink`. The topic is the secret: `safeStorage`, write-only over IPC, scrubbed
  from errors. Messages never carry paths or tool input.
- Browser tab: main-owned `WebContentsView` (not `<webview>`), own partition, sandbox, no preload, permissions denied,
  `http(s)` only. It is hidden while the palette or tasks drawer is open (a native view paints on top).
- Markdown: `marked` with raw HTML escaped, then `DOMPurify`.

## Permissions and sessions
- Sessions start in `default` with `allowDangerouslySkipPermissions: true` so the HUD can switch to bypass later
  (confirm + banner). The CLI may change mode itself; follow `system/status.permissionMode`.
- "Always allow" rules live in the hub's `permissions.json` per project, never in the repo. From CLI suggestions only
  `addRules` + `allow` are kept, returned with `destination: 'session'`.
- Bash prefix rules (`x:*`) never match commands containing shell operators. A bare Edit / Write rule means "inside
  this project" and is never passed to the SDK (which would read it as everywhere).
- Folder trust (`trust.json`): untrusted folders load only `settingSources: ['user']`; applies to new tabs.
- With streaming input, `system/init` arrives only after the first user message; commands and models come from
  `query.initializationResult()`.
- Resume needs the same `cwd`; the session index rejects another folder. Tabs do not survive a restart.
- Interrupt is not a failure (`classifyResult` returns "Stopped").
- Custom session names live in `session-org.json`; the index `title` is never overwritten (resume reads it).

## Projects, data, main process
- Project root is `%USERPROFILE%\Documents`, not `app.getPath('documents')` (redirected to OneDrive on this PC).
  The scanner reads one level only; chokidar `depth: 0`.
- All hub data lives in userData (`projects.json`, `notes.json`, `commands.json`, `layouts.json`, `usage.json`,
  `stats.json`, `limits.json`, ...), sanitized in main. Nothing is written into project folders.
- Main only accepts project paths the scanner lists. Saved command text is read from main's store by id.
- Saved commands run in `powershell -NoExit` with the text in `HUB_CMD`; a hidden OSC marker reports the exit code.
- Git: `execFile` with `--` before paths, `GIT_TERMINAL_PROMPT=0`, pull `--ff-only`, force push
  `--force-with-lease`; destructive actions confirm inline. Pass ISO dates to `--since`.
- Quick-prompt hotkey defaults to Ctrl+Alt+H (Ctrl+Alt+Space is taken on this PC).
- Toasts only when the HUD is not focused.
- Morning briefing and attention report make no Claude call. `lastRun` is owned by main and always stamped.
- Windows features without native modules use one PowerShell child each (voice, notifications, desktop windows).

## Privacy
- PC notifications: only app id and toast id are read. The report reads titles and text only with an explicit
  switch, and never writes them to disk or sends them to Claude.
- Desktop host never reads window titles, process names or media titles.
- Event log `stats.json` stores only `{t, kind, project}`, kinds whitelisted. It is buffered (a crash can lose 5 s).
- The roaming mascot's watcher is in memory only; no screenshots or input logging.

## Usage and plan limits
- Usage comes from the result's `modelUsage` (cumulative per query): only the increase is added, per session, day and
  model. Cost is an SDK estimate.
- Stats day buckets use calendar arithmetic, never `86400000` ms (DST).
- Plan limits use `rate_limit_event` plus the experimental usage call (feature-detected, re-check after SDK bumps).
  claude.ai login only; no process is spawned just to refresh.

## UI
- Own 12-column snap grid (`shared/layout.ts`) and own SVG chart kit; no layout, chart or DnD libraries.
- Themes: `steel-amber` (default), `oxide-bone`, `phosphor-lime`; old ids migrate. They differ by ground, not just
  hue. Amber is the one signal colour in the default. Rejected: glow-everything violet / mint, numbered section tags,
  all-caps tracked labels. State is never shown by colour alone.
- Fonts are bundled locally (CSP): Chakra Petch, IBM Plex Sans, JetBrains Mono.
- `hud/switcherList.ts` has that name because `sessionSwitcher.ts` clashes with `SessionSwitcher.tsx` on Windows.
- Break timer (phase 62): the HUD's mascot director owns the offer / countdown; the pet only shows it and sends button
  presses back. Main times the countdown's end and wakes the HUD, because a minimized HUD's timers are slowed
  (`backgroundThrottling` stays on: the roaming layer relies on the page being hidden). It is a card of its own, not part
  of the speech bubble, so it works with bubbles off and on every page.

## Voice
- Natural voices (phase 66): Kokoro v1.0 full precision through `sherpa-onnx-node` **pinned to 1.13.8**. On the test PC
  (CPU, 4 threads) it made 4.4 s of speech in about 2.8 s; int8 took twice as long as playback, more threads did not
  help. 2.x drops words that are not in its lexicon ("typecheck", "Vitest") and could not run Piper. Windows speech
  below stays as the fallback.
- Speech to text (phase 71): Parakeet TDT 0.6b **v2** int8 (English, like the old recognizer) through the same
  sherpa-onnx runtime; v3 is multilingual (Estonian too) if that is ever wanted. About 480 MB download plus the 17 MB
  gigaspeech wake-word model, one button. `System.Speech` is used until it is installed, and after Parakeet has failed
  once (until restart).
- Mic (phase 71): for Parakeet and the wake word the HUD renderer records (`getUserMedia` + AudioWorklet, 16 kHz) and
  sends the samples to main; the Windows fallback still records in main. Audio stays in memory, never on disk. Each
  model runs in its own utility process, so transcribing never stalls the wake word.
- Wake word (phase 71): "Hey <character>", off by default, only while the HUD process runs (also minimized or in the
  tray). The phrases are hand-stored BPE tokens (cut once from the model's `bpe.model`; Nyx also as "Nix" / "Nicks").
  A loudness check ends the sentence (no extra VAD model). The text goes to the open session, else the one open last;
  the microphone is ignored while the mascot speaks or during hold to talk.
- Rejected: Piper. Its engine is GPL-3.0, voice licences differ per voice (`lessac` research only, `hfc_female`
  non-commercial), and the clean ones (`kristin`, `ljspeech`) are real readers' voices.
- **Open before any public release:** model weights are Apache-2.0 and the npm package says Apache-2.0, but 1.13.8
  very likely links espeak-ng (GPL-3; not verified from its build) and the model ships `espeak-ng-data`. Voice
  provenance: the Kokoro card does not say whether any voice is modelled on a real person.
- Voices are placeholders (Shard `af_kore`, Volt `af_bella`, Nyx `af_heart`): the user wants more personality that
  fits each character (Nyx: kuudere).
- The model (350 MB download) is fetched on request into `userData/voice-models`, size and SHA-256 checked, unpacked
  with Windows' `tar.exe`. Not bundled and not in git. The installer grows only by the runtime (now about 300 MB).
- Synthesis runs in a utility process (stopped after 5 idle minutes), chunk by chunk with one chunk of lookahead. The
  PowerShell host plays the WAVs; the mouth follows each clip's loudness (Kokoro gives no visemes here).
- Windows `System.Speech` (offline, free, gives visemes). Its mic stays in main; text is passed only as base64.
  Rejected: Web Speech API, `speechSynthesis`, Whisper / cloud STT. OneCore voices are not visible to it.

## Mascot and art
- Characters Shard, Volt, Nyx are original. The sprite technique was inspired by github.com/lachydotmcg/capri-desktop:
  technique only. Its code and art are PolyForm Noncommercial (and its character is third-party fan art), so nothing
  is copied. Faceted cyberpunk references are style vocabulary only.
- Pipeline: Gemini sheets (raw in gitignored `art-src/ai/`) -> `npm run pack:ai` (Illustrated) ->
  `npm run bake:styles` (Smooth, Pixel). Only packed / baked strips are committed. Re-packs must stay deterministic.
- Clips without art borrow the idle strip plus `clipMotion`. Eyes-only gaze exists for Shard only.
- Art style is stored per character. The hologram backdrop is a toggle, off by default.
- Zap (glitch teleport) is the default travel; smooth walking is a setting. Calm mode caps flashes at ~3 per second.
- Desktop behaviour (perch, toss, nap, dance) is decided in main by pure `shared/` code; the pet only plays clips.
- Fresh persona lines are opt-in (cost tokens) and prefetched, because a one-shot takes about 5 s.
- Rejected: Rive (free export has a watermark; removed).

## Live2D
- `live2d` is a style for Shard and Volt, rendered offscreen and blitted into the mascot canvas, so zap, glitch and
  pet geometry keep working. Illustrated is the fallback. One WebGL renderer per window (shader singleton).
- CSP unchanged: `@pixi/unsafe-eval` instead of `unsafe-eval`.
- Cubism Core is tracked in git (user decision, private repo). Review Live2D's licence before anything goes public.
- Stay on Cubism FREE (PRO is paid). Walk and perch are separate models per character to fit the caps.
- Shard walks with a 3/4 model mirrored by `facing` (user's choice: a real stride). Walk legs swing 0.65, run 1.0.
- Volt walks the same way (`volt-walk`). Her legs are longer, so she swings 0.55 walking and 0.85 running.
- Walk and seated rigs have no separate hair or iris layers, so those parameters are not keyed.
- Seated size is 0.79 of the canvas for Shard and 0.74 for Volt (limit below `PERCH_SEAT_FRAC`), so a seated head is
  smaller than the standing one. Volt's sheet draws the legs at full length, so her split script foreshortens them
  (thighs to 0.5, shins to 0.74); without it she would only fit at 0.63.
  `perch_music` moves at a fixed 1.7 beats per second.
- Both lie as the standing model turned flat in code (no lying art); a slumped seated model did not read as lying.
  The Illustrated strip only stands in for a seated model that is not ready.
- Physics is damped springs in code, not `physics3.json` (evaluated too early by pixi-live2d-display).
- Volt's split leftovers are removed from the exported texture by a script, which avoids a new split and re-rig.
- Nyx's Live2D halo is its own floating layer, left out of the generated art (user's choice). Phase 50 cuts the ring
  from `nyx-sheet.jpg` without its glow, or draws it.
- Nyx's hair-tip pixel effect is dropped (user's choice): loose squares break the cutout.
- Nyx's Live2D art is on green (magenta is too close to her purples) and the sheet is a single front view in 3:4
  (1792x2400, figure about 2260 px). No 3/4 view: the rig does not use one. In the seated art the twin tails pass
  behind the ledge, so the phase 52 split must fill that strip.
- Nyx's halo is drawn by `split_nyx.py` (a flat ring), not cut from the old sheet.
- Nyx walks with a 3/4 model made from the older `nyx-sheet.jpg` (no new art needed). `split_nyx_walk.py` drops its
  halo and loose pixel squares, redraws the hair tips, blurs the pixel grid and draws the flat halo.
- Her ponytail is swung 10 degrees inward there: wider, the canvas fit drew the walking figure about 23% smaller than
  the standing one. Her swing is 0.64 walking and 0.98 running (legs 2% longer than Shard's).
- Nyx's seated model has the standing model's head size (`height` 0.847): her art has the same pixel scale, and the
  legs are foreshortened (thighs 0.55, shins 0.8). The long sleeves end on the edge and stay in the torso layer; the
  split rebuilds the twin tails where the drawn ledge hid them.
- A Live2D character without a seated model perches with the Illustrated strip; without a walking model, it walks
  with the standing one (phase 50).
- Project list order (phase 54) is applied in main, so the grid, picker, palette and quick window share it. Git activity
  is cached in `projects.json`: the list never waits for git and starts in a settled order after a restart. Activity that
  was never read counts as active. While the pointer is on the grid only background updates are held back.
- UI scale (phase 55) is the HUD's zoom factor, so `hud.css` keeps its px sizes. The embedded browser view bounds are
  multiplied by it in main. The zoom keys are caught with `before-input-event`, which also keeps the default menu zoom
  out. Packaged (`file://`) pages zoom per file, so the pet is not zoomed; in `npm run dev` all windows share one origin
  and may zoom together (not checked).
- The accent override replaces `--secondary` (`--accent`), shifted lighter until it has 4.5:1 contrast on `--panel2`.
- HUD bounds are tracked by hand: `getNormalBounds()` was wrong on a second monitor with another scaling, and at 125%
  the window came out a few px larger on every launch (changes of 3 px or less are ignored).
- Shell layout (phase 56) is one object in `layouts.json` next to the panel pages: sizes are `--sz-*` CSS variables and
  CSS caps them to the window, so a saved size never needs rewriting for a small screen. "Reset layout" (Ctrl+Shift+9)
  clears it, every panel page and the prompt box height; appearance has its own reset (Ctrl+Shift+0). Tall boxes keep
  `max-height`, so their bar sets a limit.
- Phase 57: the panel grid went to 24 columns and 14 px rows (was 12 and 40). Gap unchanged, so doubling a saved cell
  keeps every pixel; layouts are marked `v: 2` and anything else is doubled on load.
- The projects page is a panel grid, so the phase 56 settings for its side panel and header band (width, side,
  hidden) are gone; saved values are dropped. Hide, move and resize them in "Edit layout".
- Both Home pages offer every panel; a page's other panels start hidden. Presets are per page and "Reset layout"
  keeps them. An urgent card state stays visible even with the status field switched off.
- Phase 58: mascot size is a px height per place (`localStorage` `mascot.sizes`, migrated from the old preset name).
  Limits are 160-480 (panel), 80-280 (roaming) and 140-480 (pet), because the drawn strips are only 384 px tall.
  The canvas follows live DPI changes (`useDpr`), so a pet moved to another monitor redraws at its resolution.
- Phase 58: `petPosition` also stores the window edge; a changed size keeps the feet in place, and a save without it
  counts as the old 360 px window. The preferred monitor limits where the pet appears, strolls and hops, not dragging.
  Lock stops drag, stroll and perch; perch also needs "always on top".
- Phase 59: the mascot canvas is wider than the figure box by 20% per side (`CANVAS_BLEED`) with negative margins, so
  layout, perch and feet geometry are unchanged. No baked strip touches its cell edge, so no re-pack was needed.
- Phase 59: walking beats the forced `dance` pose. "Playing" is whatever Windows media sessions report (a browser tab
  or a player that does not report its stop counts); the app's own flag is now cleared when the poll stops.
- Phase 59: the hologram backdrop is removed. `pet size` worked; it only shows while the app is minimized, so the
  size sliders are now labelled by place.
- Phase 60: a test animation overrides inputs only (`@shared/testAnim`). The preview draws its own controller, so Live2D
  motion state is kept per controller. A pet test pauses the pet's own behaviour and ends when the pet is shown or hidden.
- Phase 63: Windows reports YouTube in Chrome and Edge as music, VLC reports no media session, the Windows player tells
  video from audio and Spotify says music. With the user's approval the desktop host now also reads the playing app's id:
  known browsers count as video, other apps keep their type. The id never leaves the host. So music played in a browser
  shows the watch pose, and VLC is not supported.
- Phase 63: watching reuses the idle / perch clips; a drawn holographic screen and the gaze carry it, so no new art.
  Media is now polled while the app is open (not only while the pet shows), and a playing video holds off the nap.
  "Stay during full-screen video" keeps the pet only while a video is reported as playing.
- Phase 64: moods are timed gestures in `shared/mood.ts`, two variants each, added on top of the Live2D parameters
  within each rig's angle limits. Packed strips play their own frames and only get the effects. Quiet follows the
  app's calm switch only, not the Windows reduced-motion setting, which is on on this PC and would hide the effects.
- Phase 65: signature effects (user's choice: Shard crystals, Volt arcs, Nyx halo glow) are drawn in code over any art
  style, anchored on the figure just drawn and inside its body motion. Live2D finds Nyx's halo as the highest art mesh;
  styles without a halo get the glow above the head. They keep fixed art colours (not the theme's), have their own off
  switch on the Mascot page and show a still picture in calm mode. Strength follows mood; a poke, praise or turning
  happy (a finished task) boosts it for a few seconds.
- Phase 67: the user picked all three mockups, switchable on the Mascot page and in Appearance: Command deck
  (default), Bento wall and Anatomy scan (mockups in git history). Each setting is written once as a card
  (`mascot/page/cards.tsx`); the layouts only place cards. Shared controls live in `renderer/src/ui/` for phase 68.
  The choice is kept in localStorage. Short option lists became segmented buttons and the character a portrait picker.
- Phase 68: the other Home subpages use `SubPage` + `SectionCard` and the shared controls. Inside a Dashboard grid
  cell, cards lose their own frame. The Projects page keeps its own design.
- Phases 69-81 planned from a look at Capri Desktop, Claude Code GUIs (Conclave, FleetCode, Code Bar) and AI desktop
  pets. Worktrees are opt-in per session ("New branch"), with a setting to make them the default. Outside sessions:
  read `~/.claude/projects` logs read-only; optional hooks go only into the user-level `~/.claude/settings.json`,
  never a repo's `.claude/` (no git diffs in other repos). Speech: Parakeet via sherpa-onnx (~600 MB is fine).
  Games: tic-tac-toe and chess. Permission presets apply to sessions, since the mascot has no PC actions of its own.
- Phase 69: a worktree session stays filed under the project (permissions, trust, session index, usage); only the SDK
  `cwd`, the terminal and the Git panel use the worktree folder. The base branch is kept in git config
  (`branch.<name>.hubBase`), so worktrees left by a crash can still be merged or removed. A merge with conflicts is
  aborted and the files are listed. Branches are deleted only when git sees them as merged.
- Phase 70: outside sessions come from the logs (`fs.watch` plus a 2 s poll; only lines newer than the watcher). The log
  format is internal to Claude Code, so unknown lines are ignored. They move the mascot, task list and tray, but send no
  toasts, phone alerts or statistics, since their own app notifies. A closed terminal writes nothing, so a silent task is
  dropped after 11 min running, 60 min waiting or 30 min done.
- Phase 70: the only hook is `PermissionRequest`, in exec form (`powershell.exe` + `args`, no shell), running a script
  from userData that writes the event to a named pipe (one pipe per userData folder), prints nothing and exits 0.
  Approving gives no event, so a task stays "waiting" until the tool's result is logged. The hub's own sessions are
  skipped (`DESKTOP_HUB_SESSION` for the hook, session ids for the logs); its one-shot queries no longer write logs.
- 2026-11-30: planned work moved from phase files to GitHub issues (label `phase`); phases 72-81 are issues #3-#12.
  Phases already built but open (40-66) stay as files.
- PR 2 review fixes: resuming a session whose worktree was removed opens a closed tab with the history only. Removing a
  worktree asks first when ignored files would be lost (dependency and build folders excluded). The permission hook gives
  no tool use id, so a logged result answers a request by the tool name and input of its call.
- Phase 72: the bond is saved per character in localStorage, like the other mascot settings. It loses 8 points a day
  after a day without that character. Pats earn at most once per 30 s; mini-games get their gain in phase 73. "Never
  during typing" reads no keys: mischief needs 3 s without any keyboard or mouse input (and under 90 s, so someone is
  there). The desktop host moves the cursor and other windows only on command, and lets the cursor go if the user moves it.
- Phase 73: chess uses chess.js and the lite single-threaded Stockfish.js build (about 2 MB; no COOP/COEP headers).
  `stockfish` is a devDependency, so the package's 200 MB of other builds stay out and Vite bundles only two files; the
  script gets the .wasm address in its URL hash. It is GPL-3.0: the licence text ships with the app, and giving the app
  to others means offering the matching source too (see OPEN-ITEMS, "Before going public"). Easy is skill 0 at depth 1,
  medium skill 6 at depth 6, hard full skill for 1 s. A "good move" is judged by material and double threats, without
  engine analysis. Only a win against the mascot adds to the bond.
