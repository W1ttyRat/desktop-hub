# Architecture

## Processes
```
main (Node)
  projects/scanner.ts       Documents top level + manual list; chokidar depth: 0
  projects/activity.ts      cached git activity; order and groups come from shared/projectList.ts
  claude/sdkPaths.ts        where the SDK's spawned executable lives (dev vs. packaged/asar-unpacked)
  claude/auth.ts            auth mode (a/b), safeStorage key, ALLOW_LOCAL_LOGIN flag
  claude/sessionManager.ts  per tab: message queue → AsyncIterable prompt → query(); events → IPC;
                            canUseTool → HUD permission request; interrupt/abort on tab close + app quit
  store/                    electron-store: settings, manual folders, hidden/pinned, session index, theme
  outside/                  Claude sessions outside the hub: log watcher and parser, optional hook (settings installer,
                            named pipe), mapped onto tasks marked `outside`
  windows/                  hud.ts (frameless), pet.ts (transparent, alwaysOnTop, click-through), companion.ts
  desktop/                  PowerShell host: window rects + media kind (none, music, video)
  stats/                    event log + pure aggregation
  tray.ts                   always-present tray: Show / Quit
preload                     typed contextBridge API (window.hub)
renderer (React)
  hud/                      layout, project grid, tabs, chat, permission panel, theme switcher
  mascot/                   see its README
  games/                    tic-tac-toe (own minimax) and chess (chess.js + Stockfish in a web worker)
  charts/                   SVG chart kit
  theme/                    3 token sets
shared/                     IPC contracts, session events, pure tested logic
```
Other main features (terminal, git, tasks, routines, report, usage, limits, voice, phone) each have their own folder.

## IPC contracts
All channels typed in `src/shared/ipc.ts`. Renderer calls `window.hub.<area>.<fn>()` (invoke/handle);
main pushes events on named channels the preload exposes as `on*` subscribe functions returning an unsubscribe.
Secrets never cross IPC toward the renderer (the renderer can only *set* a key and read `hasKey: boolean`).

## Session options (always explicit)
```ts
query({ prompt: asyncIterable, options: {
  cwd: projectPath,
  settingSources: ['user', 'project', 'local'],   // only ['user'] for untrusted folders
  systemPrompt: { type: 'preset', preset: 'claude_code' },
  allowedTools: ['Skill', ...hubRulesAsStrings],
  permissionMode, canUseTool, hooks: { PreToolUse: [...] },
  env: buildChildEnv(authMode, key),         // from process.env, see childEnv.ts
  pathToClaudeCodeExecutable: sdkExecutablePath(), // see DECISIONS (SDK and packaging)
}})
```
- `allowedTools` only auto-approves tools; it does **not** restrict which tools Claude can use (use `disallowedTools`).
- Streaming input: each tab owns a queue; the prompt is an async generator that yields queued user messages.
- `PreToolUse` hook feeds the mascot because auto-approved calls never reach `canUseTool`.

## Mascot
- Session events → `MascotDirector` (`mascot/director.ts`) → `MascotController` inputs → HUD and pet window (mirrored
  over IPC). Inputs and reducer: `src/shared/mascot.ts` (`state`, `emotion`, `isTalking`, `lookX/lookY`,
  `blink`/`poke` counters, `visemeIndex`, `pose`, `facing`, `sizes`).
- Sprites: `resources/mascot/{illustrated,smooth,pixel}-<char>/` (Shard's Illustrated is `illustrated/`) listed in
  `baked.json`. `shared/sprites.ts` (clip table), `shared/recolor.ts` (per theme), `shared/rig.ts` (sizes, poses).
- Pet hit-test reads the alpha of the last drawn frame; the pet window is a square whose edge is the pet height (`sizes.pet`,
  limits in `MASCOT_LIMITS`); window options (`@shared/petOptions`) come from the HUD over `pet:options`.
- Style and character live in localStorage, shared by HUD and pet through the `storage` event.
- Roaming: `shared/roam.ts` (perches from DOM panels, `Roamer`), `shared/zap.ts`, `shared/ask.ts`;
  `mascot/RoamLayer.tsx`. The pet asks for strolls (`pet:walk`) and main moves the window.
- Desktop companion: `main/windows/companion.ts` drives perch / toss / nap / watch / dance with `shared/perch.ts`, `toss.ts`,
  `desktop.ts`. IPC `pet:companion` (settings), `pet:pose` (forced pose), `pet:media` (media kind
  for the in-app mascot; `shared/media.ts`, effects in `mascot/effects.ts`). Signature effects per character: `shared/signature.ts`, drawn by
  `mascot/signaturePaint.ts`.
- Mini-games: `games/` reports to `MascotDirector.game()` (move, good move, won, lost, draw). Rules and levels are
  pure and tested; `chessEngine.ts` speaks UCI to the worker made in `stockfishWorker.ts`. Unfinished games are kept in
  localStorage. "Play" on the break card is a break action; from the pet, main also brings the app window up.
- Live2D: `mascot/live2d/` (player, model loader), `shared/live2d.ts` (parameters, model per clip),
  models in `resources/live2d/<model>/`. How it works: `phases/phase-40-live2d-style.md`.

## Theme tokens
Shell layout (`shared/shell.ts`, `main/shellIpc.ts`, `renderer/hud/shellStore.ts`): sizes, sides, collapsed areas
and the Home rail. Every resize bar is `hud/Splitter.tsx`; side columns use `hud/SideArea.tsx`.

Panel pages (`shared/layout.ts`, `hud/PanelGrid.tsx`): 24 columns, 14 px rows, saved per page in `layouts.json`
(`projects`, `home` = dashboard, `project`) with named presets per page. The two Home pages share one panel catalog
(`hud/homePanels.ts`). Project card view, size and fields (`shared/cardPrefs.ts`) are saved with the project list
settings.

Look settings (`shared/appearance.ts`, `main/appearanceIpc.ts`, `renderer/theme/appearance.ts`): stored in main, UI
scale as zoom factor, the rest as CSS variables on `<html>` (`--chat-size`, `--code-size`, `--code-font`, fonts,
accent) and `data-density`.
CSS custom properties on `:root[data-theme=…]` (`theme/themes.css`). Themes: `steel-amber`, `oxide-bone`,
`phosphor-lime` (`src/shared/theme.ts`).

## Security
contextIsolation + sandbox, nodeIntegration off, strict CSP, sanitized Markdown with raw HTML off,
`shell.openExternal` only for checked `http(s)` URLs.
