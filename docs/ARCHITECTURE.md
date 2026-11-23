# Architecture

## Processes
```
main (Node)
  projects/scanner.ts       Documents top level + manual list; chokidar depth: 0
  claude/sdkPaths.ts        where the SDK's spawned executable lives (dev vs. packaged/asar-unpacked)
  claude/auth.ts            auth mode (a/b), safeStorage key, ALLOW_LOCAL_LOGIN flag, child env builder
  claude/sessionManager.ts  per tab: message queue → AsyncIterable prompt → query(); events → IPC;
                            canUseTool → HUD permission request; interrupt/abort on tab close + app quit
  store/                    electron-store: settings, manual folders, hidden/pinned, session index, theme
  windows/hud.ts            frameless HUD window
  windows/pet.ts            transparent, frameless, alwaysOnTop, skipTaskbar, click-through outside hit area
  tray.ts                   always-present tray: Show / Quit
preload                     typed contextBridge API (window.hub)
renderer (React)
  hud/                      layout, project grid, tabs, chat, permission panel, theme switcher
  mascot/                   MascotController, CanvasMascot, (later) RiveMascot, HologramLayer, SpeechBubble
  theme/                    3 token sets
shared/                     IPC contracts, mascot inputs, session events
```

## IPC contracts
All channels typed in `src/shared/ipc.ts`. Renderer calls `window.hub.<area>.<fn>()` (invoke/handle);
main pushes events on named channels the preload exposes as `on*` subscribe functions returning an unsubscribe.
Secrets never cross IPC toward the renderer (the renderer can only *set* a key and read `hasKey: boolean`).

## Session options (always explicit)
```ts
query({ prompt: asyncIterable, options: {
  cwd: projectPath,
  settingSources: ['user', 'project', 'local'],
  systemPrompt: { type: 'preset', preset: 'claude_code' },
  allowedTools: ['Skill', ...hubRulesAsStrings],
  permissionMode, canUseTool, hooks: { PreToolUse: [...] },
  env: buildChildEnv(authMode, key),         // from process.env, see auth.ts
  pathToClaudeCodeExecutable: sdkExecutablePath(), // see DECISIONS (packaging spike)
}})
```
- `allowedTools` only auto-approves tools; it does **not** restrict which tools Claude can use (use `disallowedTools`).
- Streaming input: each tab owns a queue; the prompt is an async generator that yields queued user messages.
- `PreToolUse` hook feeds the mascot because auto-approved calls never reach `canUseTool`.

## Events → mascot
Session events (thinking, streaming, tool request, done, error, PreToolUse) → `mascotBus` → controller inputs →
HUD and pet windows (pet over IPC).

## Mascot inputs (Rive-compatible)
`state` (idle/thinking/talking/worried/happy/sad/sleeping), `emotion`, `isTalking`, `lookX/lookY`,
`blink`/`poke` triggers, `visemeIndex`.

## Theme tokens
CSS custom properties on `:root[data-theme=…]`: `--bg`, `--bg-panel`, `--primary`, `--secondary`, `--text`,
`--text-dim`, `--glow`, `--danger`. Themes: `violet-mint`, `amber-ice`, `crimson-white`.

## Security
contextIsolation + sandbox, nodeIntegration off, strict CSP, sanitized Markdown with raw HTML off,
`shell.openExternal` only for checked `http(s)` URLs.

## Roaming mascot (phase 27)
`shared/roam.ts` (perches, behavior weights, `Roamer` walker), `shared/pose.ts` (pose to canvas transform), `shared/ask.ts` (watch events to reaction, `AskGate`).
Renderer: `mascot/RoamLayer.tsx` (overlay, measures the DOM, drives `Roamer`, dispatches `pose`/`facing` to the shared controller), `watchBus.ts` (in-memory events from App/ProjectPage/NotesTodo), `roamSettings.ts` (chattiness + `askGate`).
Pet: the HUD forwards the `roam` toggle (`pet:roam-flag` to `pet:roam`); the pet asks for strolls (`pet:walk`), main moves the window and reports `pet:walking`.

## Mascot body (phase 29)
Full-body Shard: `shared/rig.ts` (skeleton, per-pose keyframes, `RigSmoother`, `MASCOT_HEIGHTS`/`MASCOT_ASPECT`) drives `drawShardGirl` limbs; `CanvasMascot` size = character height, `scale` input (small/medium/large) mirrored to the pet; pet window is a fixed square (`PET_WINDOW`), hit-test in `petHit.ts`. Rive Wisp stays a bust.

## Statistics (phase 31)
- Main: `src/main/stats/` - `aggregate.ts` (pure `buildStats`: usage + event log + commit times -> `StatsData`), `store.ts` (`stats.json` event log, capped), `statsIpc.ts` (`stats:get/log/clear/info`, `stats:changed`; git scan with pool of 3 + 60 s cache). Events are logged from `sessionIpc.broadcast` (turn start/end, tool, permission), `tasksIpc` (task done/failed), the notes IPC (todo add/done) and the mascot director (poke/praise via `stats:log`).
- Shared: `src/shared/stats.ts` (types, event whitelist/sanitize, request parser).
- Renderer: `charts/` (SVG kit + `scale.ts`), `hud/useStats.ts` (debounced refresh on `usage:changed` / `stats:changed`), `hud/StatsPanels.tsx` (Statistics page, dashboard panels, project Stats panel).
