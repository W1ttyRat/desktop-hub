# Architecture

## Processes
- **main** (`src/main/`): one folder per feature. Notable files: `projects/scanner.ts` (Documents top level + manual
  list, chokidar `depth: 0`), `projects/activity.ts` (cached git activity; order from `shared/projects/projectList.ts`),
  `claude/sessionManager.ts` (per tab: message queue -> AsyncIterable prompt -> `query()`, events -> IPC, `canUseTool`
  -> HUD permission request, interrupt on tab close and quit), `claude/auth.ts` (mode, safeStorage key,
  `ALLOW_LOCAL_LOGIN`), `claude/sdkPaths.ts` (SDK executable, dev vs packaged), `outside/` (log watcher, parser,
  optional hook, mapped onto tasks marked `outside`), `windows/` (frameless HUD, transparent click-through pet,
  companion), `desktop/` (PowerShell host: window rects, media kind), `stats/`, `store/`, `tray.ts`.
- **preload**: typed `contextBridge` API (`window.hub`).
- **renderer** (`src/renderer/src/`): `hud/` (feature folders: `chat/`, `sessions/`,
  `projects/`, `git/`, `terminal/`, `voice/`, `home/`, `settings/`, `shell/`, `common/`), `mascot/` (see its
  README), `games/` (own tic-tac-toe minimax; chess.js + Stockfish worker), `charts/` (SVG kit), `theme/`, `ui/`.
- **shared** (`src/shared/`): IPC contracts, session events, pure tested logic.

## IPC
All channels are typed in `src/shared/ipc/`. The renderer calls `window.hub.<area>.<fn>()` (invoke / handle); main
pushes named events exposed as `on*` subscribe functions returning an unsubscribe. The renderer can only set a secret
and read `hasKey`; secrets never come back over IPC.

## Session options (always explicit)
```ts
query({ prompt: asyncIterable, options: {
  cwd: projectPath,                                // or the session's worktree
  settingSources: ['user', 'project', 'local'],   // only ['user'] for untrusted folders
  systemPrompt: { type: 'preset', preset: 'claude_code' },
  allowedTools: ['Skill', ...hubRulesAsStrings],
  permissionMode, canUseTool, hooks: { PreToolUse: [...] },
  env: buildChildEnv(authMode, key),              // from process.env, see claude/childEnv.ts
  pathToClaudeCodeExecutable: sdkExecutablePath(),
  enableFileCheckpointing: true,                  // "Rewind to here"
  resume, resumeSessionAt,                        // resumed / rewound sessions
}})
```
- `allowedTools` only auto-approves; restrict with `disallowedTools`.
- Rewind (`claude/rewind.ts`, `SessionManager.rewind`): each sent message carries the hub's own `uuid`, which is its
  checkpoint id. Files: `query.rewindFiles(uuid)`. Chat: the tab restarts its query with `resumeSessionAt` = the entry
  before the message.
- Images: `sessions.send` takes bytes; main sends them as base64 image blocks before the text.
- Streaming input: each tab owns a queue; an async generator yields queued user messages.
- The `PreToolUse` hook feeds the mascot, because auto-approved calls never reach `canUseTool`.

## Mascot
- Session events -> `mascot/director.ts` -> `MascotController` inputs -> HUD and pet window (mirrored over IPC). Inputs
  and reducer: `shared/mascot/mascot.ts`.
- Sprites: `resources/mascot/{illustrated,smooth,pixel}-<char>/` (Shard's Illustrated is `illustrated/`), listed in
  `baked.json`; `shared/mascot/sprites.ts` (clips), `shared/mascot/recolor.ts` (per theme), `shared/mascot/rig.ts` (sizes, poses).
- Pet hit-test reads the alpha of the last frame. The pet window is a square of edge `sizes.pet` (limits
  `MASCOT_LIMITS`); window options (`shared/mascot/petOptions.ts`) come from the HUD over `pet:options`. Style and character
  are in localStorage, shared by HUD and pet via the `storage` event.
- Roaming: `shared/pet/roam.ts` (perches from DOM panels, `Roamer`), `shared/mascot/{zap,ask}.ts`; `mascot/RoamLayer.tsx`. The pet
  asks for strolls (`pet:walk`) and main moves the window.
- Companion: `main/windows/companion/` drives perch / toss / nap / watch / dance with `shared/pet/perch.ts`, `shared/pet/toss.ts`,
  `shared/pet/desktop.ts`. IPC `pet:companion` (settings), `pet:pose` (forced pose), `pet:media` (for the in-app mascot;
  `shared/pet/media.ts`, `mascot/effects.ts`). Signature effects: `shared/mascot/signature.ts`, `mascot/signaturePaint.ts`.
- Mini-games report to `MascotDirector.game()`. `games/chessEngine.ts` speaks UCI to `stockfishWorker.ts`. Unfinished
  games are in localStorage. "Play" on the break card is a break action; from the pet, main also raises the app window.
- Live2D: `mascot/live2d/`, `shared/mascot/live2d.ts`, models in `resources/live2d/<model>/`. See the mascot README.

## Layout and theme
- Shell (`shared/ui/shell.ts`, `main/shellIpc.ts`, `hud/shell/shellStore.ts`): sizes, sides, collapsed areas, Home rail. Resize
  bars are `hud/shell/Splitter.tsx`; side columns `hud/shell/SideArea.tsx`.
- Panel pages (`shared/ui/layout.ts`, `hud/shell/PanelGrid.tsx`): 24 columns, 14 px rows, per page in `layouts.json`
  (`projects`, `home`, `project`) with presets. Both Home pages share `hud/home/homePanels.ts`. Project card view, size and
  fields: `shared/projects/cardPrefs.ts`.
- Appearance (`shared/ui/appearance.ts`, `main/appearanceIpc.ts`, `theme/appearance.ts`): stored in main; UI scale is the
  zoom factor, the rest CSS variables on `<html>` and `data-density`.
- Themes are CSS properties on `:root[data-theme=...]` (`theme/themes.css`, ids in `shared/ui/theme.ts`).

## Security
`contextIsolation` + sandbox, `nodeIntegration` off, strict CSP, sanitized Markdown with raw HTML off,
`shell.openExternal` only for checked `http(s)` URLs.
