# Desktop Hub

Personal Windows desktop app: a futuristic HUD that lists the projects in `Documents` (plus folders added by hand),
opens one Claude Agent SDK session per project in tabs (Claude Code-equivalent settings and permission modes),
and has an original holographic 2D mascot that also lives on the desktop as an always-on-top pet.
"Powered by Claude" is fine; never name it "Claude Code" or mimic Claude Code visuals. Mascot art is original.

## How to work here (token budget)
1. Read `docs/STATUS.md` first.
2. Planned work lives in GitHub issues (label `phase`). Read only the **current issue** (`gh issue view <n>`), then only
   the files it lists. Phases started before this move (40-66) keep their file in `docs/phases/`.
3. When a task is done, tick it in the issue (or the phase file and `docs/STATUS.md`). Log real decisions in
   `docs/DECISIONS.md`. The PR that finishes an issue says `Closes #<n>`.
4. One issue per session: after its done check, start the next one in a **new session**, not this one.
New phases are new issues, not new files. Files of finished phases are removed (see git history). Keep 40-48 until 48
is done: later phases reference earlier ones.

- No progress narration between tool calls, including GUI work (Cubism, Krita): no "X is done, next I'm Y".
  Write mid-task only for a question, blocker or risky action. If a harness reminder asks for an update, send a few words.
- Don't `cat` whole docs or scripts: use Grep or line ranges. Never read a saved tool-result file whole.
- Screenshots and image reads add up: take them only when needed, as small as possible, and don't reopen seen images.

## Running commands and tests
- Run terminal commands, shell commands and test scripts through a subagent with `model: haiku` (this rule is the
  request to use one). Have it report only pass / fail and the relevant error lines. File reading, search and edits
  stay in the main session.
- While working, run only the tests for changed files. Run `typecheck` and the full suite once, at the end.
- By-eye, screenshot and CDP checks: one pass, repeated only if something changed.

## Stack
Electron + React + TypeScript (electron-vite), electron-builder (Windows NSIS), `@anthropic-ai/claude-agent-sdk`
in the main process, electron-store, Vitest.

## Commands
- `npm run dev` — run with hot reload (`ALLOW_LOCAL_LOGIN` on)
- `npm run typecheck` / `npm run test`
- `npm run build:personal` — packaged app, `ALLOW_LOCAL_LOGIN` on (for you only)
- `npm run build:public` — packaged app, flag off (local-login code is not in the bundle)
- `npm run spike` — packaged hello-world `query()` check

## Folder map
- `src/main/` — main process: `index.ts`, `windows/` (hud, pet), `tray.ts`, `claude/` (sdk paths, auth, sessions), `outside/` (sessions outside the hub), `store/`
- `src/preload/` — typed `contextBridge` API only
- `src/renderer/src/` — React: `hud/`, `theme/` (3 token sets), `mascot/`
- `src/shared/` — IPC contracts and types shared by main/preload/renderer
- `docs/` — STATUS, OPEN-ITEMS, ARCHITECTURE, DECISIONS, `phases/phase-NN-*.md`

## Coding rules
- TypeScript strict; no `any` across IPC. All IPC channels and payloads are typed in `src/shared/`.
- Renderer never touches Node/Electron directly; everything goes through the preload API.
- Every SDK `query()` option that matters is passed explicitly (see ARCHITECTURE "Session options").
- Child env for the SDK is always built from `process.env` (never a bare object): it may replace the whole env.
- Keep files small; one concern per module. Tests next to code as `*.test.ts`.

## Security rules
- `contextIsolation: true`, `sandbox: true`, `nodeIntegration: false`, strict CSP, no remote content.
- Claude Markdown: raw HTML disabled + sanitized. Links only via `shell.openExternal` after an `http(s)` allow check.
- API keys only in Electron `safeStorage`; never logged, never in IPC responses, never committed.
  A pre-commit hook (simple-git-hooks) blocks staged `sk-ant-` strings — do not bypass it.
- Local-login mode (b) exists only when the compile-time flag `ALLOW_LOCAL_LOGIN` is true. Before the repo goes
  public, remove mode (b) or ship only `build:public`.
- The hub never writes into other repos' `.claude/` folders. The only Claude settings it writes is its own hook entry in
  the user-level `~/.claude/settings.json`, only while the user has switched it on (off by default): back up first, never
  touch other entries or an unreadable file, remove cleanly. Test it on a scratch copy (`HUB_CLAUDE_SETTINGS`, dev only).
- Session logs in `~/.claude/projects` are read-only; their content is only shown, never stored or sent anywhere.

## Project-scoped tooling rule
Every skill, plugin, MCP server or tool for this project lives inside this folder. Nothing in `~/.claude`, no global npm.
Skills → `.claude/skills/`; MCP servers → `.mcp.json`; plugins/permissions → `.claude/settings.json`.
Dev tools are `devDependencies`, run via npm scripts or `npx`. Git hooks use `simple-git-hooks`.

## Doc index
- `docs/STATUS.md` — progress + next up (read first)
- GitHub issues (label `phase`) — planned work: goal, tasks, files, done check
- `docs/phases/phase-40 … phase-66` — same, for phases built but still open (40-48 and 50-53 Live2D, 66 voices;
  finished ones are removed)
- `docs/OPEN-ITEMS.md` — by-hand checks still open
- `docs/ARCHITECTURE.md` — processes, IPC, session design, mascot inputs, theme tokens
- `docs/DECISIONS.md` — short decision log (incl. SDK packaging findings)
- `docs/mascot-ai-prompts.md` — prompts and tips for generating character art
- `docs/live2d-pet-workflow.md` — sheet -> layers -> Cubism model -> Electron desktop pet (Volt); repeat for other characters
- READMEs only in `src/main/claude/` and `src/renderer/src/mascot/`
