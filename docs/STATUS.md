# Status
Mascot restyled as "Shard", a faceted netrunner girl with a glitch effect (see DECISIONS, post phase 18; brief in docs/mascot-style.md).

Shard is now a baked sprite figure (Smooth / Pixel, phase 33); Volt and Nyx stay AI pictures; Rive and the code-drawn Shard are gone (see DECISIONS).
**Next up:** phase 39 plan limits is built (code only, see its box below); live check by hand, then pick the next phase. (Phase 38 HUD redesign done: 38a, 38b, 38c; spec `docs/phases/phase-38-hud-redesign.md`.) Phase 39 spec: `docs/phases/phase-39-plan-limits.md`. Phase 37 is complete (`docs/phases/phase-37-three-styles-all-characters.md`). (37e DONE 2026-11-24: old `smooth/`, `pixel/`, `manifest.json`, `drawShard.ts`, `bake-mascot`, `mascot-sheet`, `pixelart.ts`, blink/mouth overlay clips and unused CELL/STYLE_DIV pieces removed; player uses `CLIP_SPECS` + `clipDef()`; typecheck, 498 tests, electron-vite build green; NOT run live in Electron; Nyx hair clipping at the cell edge still open) (37d DONE 2026-11-24: all three characters play as sprites in Illustrated / Smooth / Pixel, style stored per character (`mascot.artStyle.<char>`, Shard reads the old key), "beta" gating and Smooth fallback removed, clips without art (dangle, stretch, tossed, land, laydown, sad, wake, arrive, leave, glitch, perch_music, worried for Volt/Nyx) borrow the idle strip with body motion in every style, Pixel cell comes from `baked.json` (124x192, div 2), per-character palette recolor, gaze only for Shard Illustrated, blink/mouth overlays and the picture path (`drawPicture`, `pictureOf`) removed; typecheck, 502 tests, build green; NOT run live in Electron: by hand pick each character x style in the Mascot panel, watch idle/walk/perch/sleep/dance without a jump, pet hit area, Nyx hair clipping) (37c DONE 2026-11-24: `npm run bake:styles` (`scripts/bake-styles.ts`, helpers `src/shared/bakeart.ts` + tests) bakes Smooth 248x384 + Pixel 124x192 (28-colour palette per character) from the illustrated strips of Shard/Volt/Nyx into `resources/mascot/{smooth,pixel}-<char>/` + `baked.json`; NOT yet used by the app; old `smooth/`, `pixel/` stay until 37e. Open for 37d: wire per-character styles (Pixel div is 2, cell in baked.json), no eyes/mouth overlays or gaze for baked strips, Nyx hair still clipped at the cell edge (needs a wider cell + re-pack), Volt/Nyx perch flat hem from the source, not seen live) (37b DONE 2026-11-24: all 9 Nyx clips packed into `resources/mascot/illustrated-nyx/` with `npm run pack:ai -- --char=nyx`; picks in `OTHER.nyx`, sources `art-src/ai/nyx-ai-<clip>.jpg` (gitignored), contact sheet `art-src/ai/nyx-contact.png`. Nyx's twin tails are wider than the 248 px cell, so `WIDE` mode in the script (hair split at the midline between figures via `growBlob(..., clampOnly)`, perch legs kept connected through the pre-erase key, global fit x0.74, sleep/wave/dance/think x0.84 more) makes her smaller than Volt in the same cell. Open for 37c/37d: hair tips still cut at the cell edge / small neighbour-hair slivers at frame edges in sleep, wave, dance, think (consider a wider cell for Nyx or a per-character cell); no eyes found (violet eyes, no gaze layer); perch still has a faint line under the ledge and legs are partly cut at the cell bottom; walk is mostly 3/4 view; not yet shown in the app) (37a DONE: all 9 Volt clips packed into `resources/mascot/illustrated-volt/` with `npm run pack:ai -- --char=volt`; frame picks in `OTHER.volt` in `scripts/pack-ai-art.ts`; sources `art-src/ai/volt-ai-<clip>.jpg` (gitignored). Open for 37c/37d: Volt gaze finder finds 0 eyes on amber eyes (no eyes-only gaze yet), magenta fringe on the hair edge (needs despill), perch has a faint line under the ledge and boots touch the cell bottom (mul 0.82), not yet shown in the app. Gemini only generates as a 2nd+ message in a chat with the sheet attached in message 1; check each download is a NEW file) (owner approved; sheet saved at `art-src/ai/volt-sheet-d.jpg`, not committed). Phases 0-36 done. Phase 36: Illustrated has walk, happy, wave, dance, think, surprised, worried + eyes-only gaze; dangle and stretch still borrow idle (see DECISIONS). Start each phase in a new session.
Post-39 mascot fixes (2026-11-24, see DECISIONS; typecheck + 568 tests green; NOT run live): Shard eyes in Smooth/Pixel, real walk cycle, happy re-cut, perch ledge removed, hologram toggle (off), roam head-room, per-character female voices. New Volt/Nyx walk + Nyx wave/think sheets packed and baked. Live check 2026-11-24 (isolated dev instance over CDP): all 3 characters x 3 styles x idle/happy/thinking render, Shard irises show in all styles, happy/perch/roam have no backdrop, roam mascot walks between panels and never goes above the window, speak() with each profile ends cleanly (Volt fastest). Not checked: the pet window, hearing the voices (pitch), walk clip live (roamer chooses it itself).
Mascot sheets 2026-11-24: new Volt walk, Nyx walk (8 frames), Nyx wave/think (3 frames, ping-pong) generated, packed, baked (see DECISIONS); typecheck + tests green; not run live.
Live test pass 2026-11-24 (dev instance with isolated userData over CDP + real mouse, plus packaged `build:personal --dir`): found and fixed two bugs: Mascot panel crashed on open (`character` used before its declaration, 37d) and the pet canvas sat top-left in the pet window instead of bottom centre (figure floated above the taskbar, clicks missed it). Verified: all 3 characters x 3 styles x 11 states without console errors, per-character style stored, pet gaze, click-through, drag/release + landing, perch on a real window edge, ride-along, fall when the window closes, size small/large, click on pet restores the HUD, packaged app draws the pet bottom-centre. Not verified: a physical mouse press-and-drag (tool blocks it; drag was driven through the pet IPC), nap, dance with music, full-screen hide, 2 monitors; perch boots sit ~15 px above the window edge (to measure); Nyx hair clipping still open.
Open from phase 36 (1): not run live in Electron. By hand: Illustrated style, move the cursor around the pet/HUD mascot and watch only the pupils move (no flip), check the new clips in all 3 themes and that hops/walk do not jump; dangle and stretch are still borrowed-idle.
Open from phase 35 (1): Illustrated style not run live in Electron (verified: packed strips viewed, 3-theme recolor sheet, typecheck, 490 tests, build). By hand: Mascot panel → art style → illustrated (beta), watch idle/perch/sleep and that other clips fall back to Smooth without a jump; pet window hit area on the AI art; perch clip sits on the window edge.
Open from phase 34 (1): verified live in an isolated dev instance over CDP with a scratch window (perch, ride along, hop, drop + land on the taskbar, fall when the window closes, nap). By hand: a real mouse throw (dangle, tumble, bounce, land), waking from a nap by moving the mouse, music playing (dance / perch_music), a full-screen app (pet hides), 2 monitors with different DPI, size small/large, Pixel style, CPU in Task Manager (host polls 1 Hz free / 4 Hz perched).
Open from phase 33 (1): verified live in an isolated dev instance (HUD roam + Mascot panel, Smooth and Pixel switch, recolor) and on contact sheets (all clips, 3 themes). By hand: the pet window (hover/drag follows the drawn pixels, size small/medium/large, Pixel at each size), talking mouth with a real voice reply, blink look, CPU in Task Manager idle and roaming vs phase 30 (not measured).
Open from phase 32 (1): not run live. By hand: pet at small/medium/large and the roam layer look slim, hit area follows the figure, zap lands right.
Open from phase 31 (1): verified live in an isolated dev instance (Statistics page, 3 themes, keyboard tooltips, dashboard + project panels). By hand: layout editor (drag/resize/hide) on the new panels, empty state on a fresh profile, a live session recording events (busiest hours, run time, tasks), mascot remark on a record day.
Open from phase 30 (1): not run live. By hand: watch it zap between panels (wind-up, gap, reveal), movement smooth/zap and calm in the Mascot panel, no click blocking at old/new spot, minimize (pet materializes) and restore, pet stroll zaps; CPU in Task Manager idle and roaming.
Open from phase 29 (1): not run live in Electron (verified by a pose-sheet harness of all 9 poses only). By hand: full body in the HUD panel, roaming layer (feet on panel edges) and pet window on both monitors; size selector small/medium/large; pet hover/drag hit area; CPU in Task Manager vs phase 27.
Open from phase 28 (1): nothing run live. Subscribe to a topic in the ntfy app, paste it on Home → Notifications → Phone, press "Send test", then let a session finish/ask for permission while the HUD is in the background.
Open from phase 27 (1): nothing was run live (code + Vitest + typecheck + build only). By hand in the dev app: watch the mascot walk/jump between panels and not block clicks; open a project page (it walks over), add a todo (question with buttons), open a dirty repo; chattiness quiet/normal/chatty; minimize: the pet waves and strolls, restore; measure CPU idle and roaming in Task Manager (frame cap 30 fps).
Open from phase 26 (1): nothing was run live (code + Vitest + typecheck + build only). By hand in the dev app: run a saved command then type in its terminal; stop a reply ("Stopped"); open the browser tab (palette → Open browser), try back/forward/reload and `file:///x`; press Praise; use "remind me now"; dev-only Claude tags visible, gone in a build.
Open from phase 25 (1): edit the project-page layout by eye once (verified live on Home Dashboard; project page only checked that it renders).
Open from phase 24 (1): not run live — look at the pet by hand on both monitors (eyes follow, hover/click/wake lines), and check Task Manager CPU with the pet idle.
Open from phase 23 (1): the toolbar was verified live against a scratch repo + local bare remote; force push and branch delete confirms were seen/coded but a real remote (auth prompts disabled via `GIT_TERMINAL_PROMPT=0`) was not tried.
Open from phase 21 (2): turn on auto-start in the installed app and reboot (login item + hidden start were only checked via `--startup` in dev); click the report toast by hand.
Open from phase 17 (1): see the briefing toast on screen and click it by hand (toast was logged live; the click → show HUD path is code-only).
Open from phase 16 (1): a real new Outlook mail making the mascot react (pipeline verified live with a synthetic toast from another app id; Outlook is matched by app id `Microsoft.OutlookForWindows…`, which was seen in the action center).
Open from phase 15 (2): a real toast click by hand (toasts were shown and logged live; the click → focus path is code-only); the tray badge dot by eye (painter is unit-tested, tooltip/menu not seen).
Open from phase 14 (1): press the global hotkey (Ctrl+Alt+H, configurable on Home) by hand with another app focused; registration and the whole send flow were verified over CDP.
Open from phase 10 (1): hold-to-talk with the real microphone by hand (the live app opened/closed the mic cleanly; recognition itself was verified by WAV loopback).
Open from phase 2 (1): click "+ Add folder" through the native picker by hand once (persistence was verified via the store).
Open from phase 1 (2): test API-key mode (a) end-to-end once a key is available; check tray → Quit by hand. (NSIS installer built in phase 18: `release/Desktop Hub Setup 0.1.0.exe`, not yet run through the installer UI.)
Decided (phase 4): mode (a) isolates `CLAUDE_CONFIG_DIR` in the public build only (see DECISIONS). Not yet tried in a packaged public build.

## Phase 0 — Docs and rules
- [x] git init, .gitignore, .env.example, .claude/settings.json
- [x] CLAUDE.md, docs/ (STATUS, ARCHITECTURE, DECISIONS, phases 00–10)
- [x] simple-git-hooks pre-commit blocks `sk-ant-` (verified with a fake key)
- [x] first commit

## Phase 1 — Skeleton + packaging spike
- [x] scaffold electron-vite + React + TS
- [x] SDK installed; what it spawns recorded in DECISIONS (native claude.exe)
- [x] packaged hello-world `query()` gets a reply
- [x] `query({ env })` replace vs. merge recorded (replaces)
- [x] frameless HUD window + tray (Show / Quit)
- [x] 3 themes + switcher (persisted)
- [x] first-run auth choice (a/b) persisted; `ALLOW_LOCAL_LOGIN` compile-time flag
- [x] done check run (3 items open + 1 risk, see phase file)

## Phase 2 — Project list
- [x] scanner (`~/Documents` + manual, one level, chokidar `depth: 0`) + Vitest
- [x] manual folders (picker), hide/pin, search, HUD cards ("Open Claude session" stub)
- [x] done check run (1 item open: native picker by hand, see phase file)

## Phase 3 — Claude sessions
- [x] streaming-input tabs, Markdown rendering, interrupt, model, commands, cost, resume, cleanup (code + Vitest, typecheck, build)
- [x] done check run live against the real SDK (see phase file; MCP part untestable: no MCP servers configured on this PC)

## Phase 4 — Permissions
- [x] mode selector (6 SDK modes, bypass banner), permission panel via `canUseTool`, always-allow store + converter (code + Vitest, typecheck, build)
- [x] done check run live against the real SDK (see phase file)

## Phase 5 — Mascot core
- [x] MascotController, CanvasMascot, HologramLayer, debug panel (Vitest reducer, typecheck, build; every state verified in a browser harness)

## Phase 6 — Mascot reactions
- [x] 6a–6d via `MascotDirector` + per-group toggles (Vitest, typecheck, build). Not yet run in the real Electron window or against a live session; do that by hand: open a tab, send a prompt, watch the Home panel afterwards

## Phase 7 — Persona bubble
- [x] line bank, optional fresh lines (a: direct Haiku, b: one-shot SDK), rate limit, SpeechBubble in the mascot row (Vitest, typecheck, build). Run live in Electron for mode (b) (bank + fresh). Mode (a) untested live (needs an API key): tick "fresh lines from Claude" and poke twice

## Phase 8 — Desktop pet mode
- [x] pet window, drag, restore, click-through, position memory, multi-monitor clamp (code + Vitest for clamp/hit-test, typecheck, vite build). NOT run live yet: do the phase-8 done check by hand (minimize/restore, 2 monitors with different DPI, unplug, tray Show). Packaging re-checked: works (the earlier failure was a transient EPERM)

## Phase 9 — Rive swap
- [x] RiveMascot on the same inputs, Wisp art in resources/mascot.riv (see DECISIONS: free-plan watermark, canvas stays default)

## Phase 10 — Voice
- [x] push-to-talk STT + TTS + viseme stream (Windows System.Speech via one PowerShell host; Vitest incl. live WAV loopback, typecheck, build; verified in the real Electron window: a real Claude reply was spoken with mouth movement)

## Phase 11 — Project workspace page
- [x] project subpage + dashboard (git, last session, resume) (Vitest for git parser, typecheck; verified in the real Electron window over CDP)

## Phase 12 — Notes and todo (per project)
- [x] notes + todo per project + global scratch list on Home, persisted in userData `notes.json` (Vitest, typecheck; verified in the real Electron window over CDP incl. full restart). "Ask Claude" action deferred (see DECISIONS)

## Phase 13 — Terminal and saved scripts
- [x] themed xterm terminal per project (node-pty, main-owned), saved commands per project with run/stop + running state on the card (Vitest, typecheck; verified in the PACKAGED exe over CDP; see DECISIONS for node-pty packaging). The transparent-terminal-background CSS tweak was not re-checked visually after the last build

## Phase 14 — Command palette + global quick prompt
- [x] Ctrl+K palette (projects, sessions, theme, mascot toggles, saved scripts, quick prompt), global hotkey + quick-prompt window with conflict handling and disable setting (Vitest, typecheck; verified in the real Electron window over CDP; real key press by hand still open)

## Phase 15 — Background tasks and alerts
- [x] `TaskTracker` in main (sessions + saved scripts: running / waiting / done / failed), toasts with per-event settings + quiet hours, title-bar Tasks drawer (stop, inline allow/deny, jump), tab dots + project-card tags + tray tooltip/badge, mascot cross-project summary (Vitest, typecheck; verified live in the Electron dev app over CDP with two parallel real sessions, a permission toast and script run/fail/stop)

## Phase 16 — PC notifications
- [x] Windows `UserNotificationListener` via one PowerShell child (polled every 3 s, app id + toast id only), per-source switches (master off by default, Outlook, Other apps) on Home, mascot reacts through `onSystem({type:'notification'})` (Vitest for classifier/detector/parser, typecheck; verified live in the dev app over CDP with a synthetic toast)

## Phase 17 — Scheduled routines
- [x] morning git briefing: daily time + weekdays-only, catch-up on launch, Run now, last result on Home, toast, mascot greeting (Vitest incl. real-git scan, typecheck; verified live in the dev app over CDP: Run now, a scheduled run firing at its time, toast logged with the HUD unfocused, mascot morning line)

## Phase 18 — Close open live checks
- [x] typecheck + 181 Vitest green; `build:public` NSIS installer built; public bundle has local-login gated off (flag folded, setter throws); packaged exe smoke-starts. The by-hand items above remain open (need a human / a real key)

## Phase 19 — Notes and todos → Claude session
- [x] "Start session" + "Copy" buttons on notes, todos, selected todos, scratch list (project picker for scratch; Vitest for text builders, typecheck, 191 tests green; verified live in the dev app over CDP incl. clipboard read-back). Optional "mark todo done" not built (see DECISIONS)

## Phase 20 — Session organization
- [x] search (name + title + first prompt), rename, pin, collapsible groups, native DnD reorder of tabs/sessions/groups + Alt+arrow keyboard fallback, persisted per project in `session-org.json` (Vitest for the reducer, typecheck, 209 tests green; verified live in an isolated dev instance over CDP incl. restart). Tab order is in-memory only (tabs do not survive a restart)

## Phase 21 — Start with Windows + attention report
- [x] Outlook research (DECISIONS), auto-start login item (`--startup` = tray + pet), once-per-day report with 5 switchable sources, report page + toast + mascot greeting (Vitest, typecheck, 229 tests green; verified live in an isolated dev instance over CDP). Claude summary and calendar not built (see DECISIONS)

## Phase 22 — Usage list
- [x] per-(session, day, model) usage in `usage.json` from SDK `modelUsage`, hub row for persona one-shots, Usage page (bars by project/day/week/model, sortable session list, CSV export, clear), "Usage this week" on the project page (Vitest for aggregation, typecheck, 243 tests green; verified live in an isolated dev instance over CDP: a real session's recorded cost = the tab's cost). Not checked by hand: the CSV save dialog

## Phase 23 — Git toolbar
- [x] "Git" section on the project page: changes with per-file stage/unstage/discard + diff, commit box with "Write message with Claude" (editable), fetch/pull/push/force push, branches (switch/new/delete), stash (push/pop/drop), log; destructive actions confirm inline; dashboard refreshes after each action (Vitest for parsers + a real temp repo incl. a local bare remote, typecheck, 254 tests green; verified live in an isolated dev instance over CDP on a scratch repo)

## Phase 24 — Livelier desktop pet
- [x] cursor eye tracking in pet mode (main polls 20 Hz only while visible, sends on change), hover / click / wake-up reactions with toggles, central `ReactionGate` (global gap, per-reaction cooldown, important events skip the queue, calm/normal/lively) (Vitest for gaze mapping + gate + director, typecheck, 270 tests green). Not checked live

## Phase 25 — Customizable layout
- [x] own 12-col snap grid (`shared/layout.ts`: clamp, push-down collisions, gravity, hide/show, migration of saved layouts), `PanelGrid` with Edit-layout mode (drag handle, corner resize, arrow-key fallback, hide/restore, reset), saved per page in `layouts.json`; project page panels (overview, sessions, git, notes, terminal) + new Home "Dashboard" (attention, routines, usage, scratch); below 760 px it stacks in one column (Vitest for model + store, typecheck, 286 tests green). Verified live in an isolated dev instance over CDP (Home Dashboard: drag, resize clamped to minimums, hide/restore, reload persistence via `layouts.json`, reset, narrow stack at the 900 px minimum window; project page renders its 5 panels). Pop-out windows not built

## Phase 26 — Fixes, clarity, browser tab, small mascot touches
- [x] saved command runs in a `-NoExit` shell with a hidden done-marker, pane stays typeable; interrupt shows "Stopped" (`classifyResult`); "what is this" lines on Routines / Attention / Usage / Notifications / PC notifications; `usesClaude` registry + dev-only colored labels, audit in DECISIONS (routines + report use no Claude); in-app browser tab (`WebContentsView`, http(s) only, palette "Open browser", optional setting for reply links); Praise button + palette entry + toggle; break reminders (off/normal/often, snooze, debug trigger) (Vitest for markers, result mapping, registry, URLs, break timing, director; typecheck, 315 tests green, electron-vite build). Not run live

## Phase 27 — Living mascot
- [x] click-through roaming layer with perches from the DOM panels, behavior weights + non-teleporting walker/jumps, 9 poses as canvas transforms, in-memory watcher (page / git dirty / todo / session result), buttoned questions throttled by `AskGate` + quiet/normal/chatty setting + `roam` toggle, remarks through `ReactionGate`, pet arrives waving and strolls the desktop edge (Vitest for roam/pose/ask/stroll/director/reducer, typecheck, 344 tests green, electron-vite build). Not run live; CPU not measured

## Phase 28 — Notifications to the phone
- [x] ntfy sink behind `PhoneSink`, topic in safeStorage (write-only), Home → Notifications → Phone panel (master off, per-event switches, hide names, only-when-away, quiet hours, min gap, send test, last result), hooks on task/briefing/report alerts, dedupe + retry/backoff, never blocks the tracker (Vitest for formatting/throttle/quiet hours/retry/sink, typecheck, 367 tests green). Not run live

## Phase 29 — Full-body Shard
- [x] `shared/rig.ts` skeleton + keyframes for 9 poses + smoother, full-body `drawShardGirl` (head, torso, arms, legs, boots, coat tails, waist line), tall canvas, glitch on the full silhouette, new `petHit` silhouette, `PET_WINDOW` 360, roam feet at `GROUND`, size setting small/medium/large (Vitest for rig + hit-test, typecheck, 378 tests green, electron-vite build). Not run live in Electron; Rive unchanged (see DECISIONS)

## Phase 30 — Zap movement
- [x] `shared/zap.ts` (hop planner: single / stutter / settle, calm timings and 3-flashes/s cap, `ZapRunner`, `ZapFx`), `Roamer` zap style (default) with smooth fallback, zap painting on the glitch engine (squash, static gap, scanline reveal, shock ring, afterimage), movement-style + calm setting, pet stroll and handoff zaps through main (`pet:move`, `pet:zap`), hit area follows the visible figure (Vitest for sequencing/timings/clamp/rate cap/roamer, typecheck, 394 tests green, electron-vite build). Not run live; CPU not measured

## Phase 31 — Graphs and statistics
- [x] SVG chart kit (`charts/`: Sparkline, BarChart, StackedBars, LineChart, Donut, Heatmap, StatTile, tested scale helpers), `src/main/stats/` pure aggregation + capped `stats.json` event log (kind/project/time only, whitelisted), Home → Statistics page (7/30/90 days), 3 dashboard panels, project Stats panel, Usage page charts, mascot `stat` remark once a day (Vitest for day buckets across DST, empty input, event sanitizing, run pairs, todo diff, scales; typecheck, 424 tests green, electron-vite build). Verified live over CDP; see the open item above

## Phase 32 — Slim Shard
- [x] `SHARD_DIMS` + rescaled bones, tapered curved torso, slim limbs/boots/pauldrons, larger head via `headScale`, curved face/limbs, outline weights + light rule/rim, `shardSilhouette()` hit-test (Vitest, typecheck, 425 tests green, build). Pose sheet checked in 3 themes; not run live in Electron

## Phase 33 — Sprite Shard (engine + baked art)
- [x] clip manifest (`shared/sprites.ts`), redrawn Shard (`art/drawShard.ts`), bake script (Smooth + Pixel, 2.7 MB, deterministic), sprite player with blink/mouth overlays at per-frame face anchors, theme recolor (mask / palette), pixel hit-test from drawn alpha, art-style setting, Rive + old drawer removed (Vitest 444 green, typecheck, build). `glitch`/`arrive`/`leave` clips baked but not wired; see DECISIONS

## Phase 34 — Perch, dangle, nap, beam, dance
- [x] window + media host (`src/main/desktop/`), `shared/perch.ts` / `toss.ts` / `desktop.ts`, `Companion` in main, 8 new clips baked (perch, perch_music, dangle, tossed, land, laydown, laydown_sleep, dance) + arrive/leave wired, Mascot panel settings (Vitest, typecheck, build). Not built: perch_blink/talk/glitch art, facing-left art, zap reveal from arrive/leave (see DECISIONS)

## Phase 35 — AI art pass (optional)
- [x] Gemini check (DECISIONS), character sheet chosen, prompts (idle, perch, sleep), `pack:ai` script + tested helpers, Illustrated style with Smooth fallback + gated setting; packed idle, perch, sleep (Vitest 490 green, typecheck, build). Not packed: happy, wave, dangle and others (see DECISIONS)

## Phase 37 — Three art styles for every character
- [x] 37a Volt clips, 37b Nyx clips, 37c bake script, 37d per-character selector + wiring, 37e legacy art path removed (see phase file and DECISIONS)

## Phase 38 — HUD redesign
- [x] 38a foundation (DONE 2026-11-24; typecheck, 507 tests, build green; NOT run live: check 3 themes by eye, chamfer borders, fonts load, prompt box grow/drag, focus rings): fonts, new theme tokens + id migration, semantic tokens, `Frame`, SVG title bar, taller auto-growing prompt box, focus rings
- [x] 38b chat view (DONE 2026-11-24; typecheck, 518 tests, build green; NOT run live: look at the chat in 3 themes, open the Sessions popover (Ctrl+J, mouse, Esc returns focus), Ctrl+N and the "+" tab button, palette entries, permission frame, tool readouts with real Edit/Write calls; context meter NOT built: no usage data reaches the renderer, see DECISIONS): status strip, reply rail, tool readouts, permission frame, command-line composer, tabs, in-chat session switcher
- [x] 38c home + motion (DONE 2026-11-24; typecheck, 543 tests, build green; NOT run live: Home band/cards/right column in 3 themes, boot sequence on a normal launch and not on `--startup` / calm / reduced motion, alert glitch on a real permission request and a failure (once, rate-limited), palette chips + signal edge, stepped tasks drawer, scanlines in Oxide/Phosphor, CPU idle): Home header band, project cards (state chip, branch/changed chips, 7-day sparkline), right column (mascot on ring motif + attention list), boot sequence, alert glitch, palette/drawer restyle, per-theme personality vars

## Phase 39 — Plan limits (5-hour + weekly)
- [x] shared reducers + tests, main `LimitsService` + IPC (rate_limit_event + experimental usage call with fallback), chat strip readout, Usage "Plan limits" panel (DONE 2026-11-24; typecheck, 564 tests, build green; NOT run live: needs a real claude.ai login. By hand: both meters in a session match `/usage`, numbers update after a turn, Usage page per-model rows + cached snapshot with a disabled Refresh when no session is open, API-key mode shows "does not apply", make the usage call throw once and see "partial", `rejected` strip + composer note, 3 themes, tooltip on focus)
