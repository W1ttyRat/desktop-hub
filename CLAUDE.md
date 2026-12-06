# Desktop Hub

Personal Windows desktop app: a futuristic HUD listing the projects in `Documents` (plus hand-added folders), one
Claude Agent SDK session per project in tabs (Claude Code-equivalent settings and permission modes), and an original
holographic 2D mascot that is also an always-on-top desktop pet. "Powered by Claude" is fine; never name it "Claude
Code" or mimic Claude Code visuals. Mascot art is original.

Stack: Electron + React + TypeScript (electron-vite), electron-builder (NSIS), `@anthropic-ai/claude-agent-sdk` in
main, electron-store, Vitest.

## Reading
- Planned work is in GitHub issues (goal, tasks, files, done check). Read only the current one, then what it needs.
- No docs are required reading. Search first, read line ranges, never read a saved tool-result file whole.
  - `docs/DECISIONS.md`: Grep your topic before changing established behaviour; add new real decisions there.
  - `docs/OPEN-ITEMS.md`: by-hand checks. Open only to add an item or when the user mentions it.
  - `docs/ARCHITECTURE.md`: only for process, IPC, session or layout design.
  - `docs/live2d-pet-workflow.md`, `docs/mascot-ai-prompts.md`: only for mascot art and rigs.
- Screenshots only when needed, as small as possible; don't reopen seen images.
- Art: if you need an image and can't draw it, try the user's local AI image generator (text to image) first.

## Where to look
IPC types are in `src/shared/ipc/` (one module per domain), the bridge in `src/preload/index.ts`. Pure logic and its tests are usually in
`src/shared/<feature>/` (mascot, pet, voice, projects, git, ui, tools, notifications, metrics). Paths below are under `src/`.

| Area | Start in |
| --- | --- |
| Sessions, auth, permissions | `main/claude/`, `renderer/src/hud/chat/`, `hud/sessions/` |
| Sessions outside the hub | `main/outside/`, `shared/notifications/outside.ts` |
| Windows, pet, tray | `main/windows/`, `main/tray.ts`, `renderer/src/pet.tsx` |
| Perch, toss, roaming, mischief | `shared/pet/`, `main/desktop/` |
| Mascot (read its README) | `renderer/src/mascot/`, `shared/mascot/` |
| Games | `renderer/src/games/` |
| Voice | `main/voice/`, `shared/voice/`, `renderer/src/hud/voice/` |
| Projects, git, worktrees | `main/projects/`, `main/git/`, `shared/{projects,git}/` |
| Saved data | `main/store/` |
| HUD, layout, theme | `renderer/src/{hud,theme,ui,charts}/` (`hud/{shell,home,projects,git,terminal,settings,common}/`), `shared/ui/` |
| Tasks, notifications, usage, stats | `main/{tasks,pcnotify,phone,usage,limits,stats,report,routines}/`, `shared/{notifications,metrics}/` |

## Commands
- `npm run dev`: hot reload
- `npm run typecheck`; `npx vitest related --run <changed source files>`; `npx vitest run <test files>`
- `npm run build`: packaged Windows installer (one build, local login always on)
- `npm run spike`: packaged hello-world `query()` check

## Testing
- While working, run only tests related to the changed files plus new ones. Add tests for new logic.
- Don't run the full suite locally unless asked: CI runs it with typecheck on every PR (not on Markdown-only PRs).
- Run `typecheck` once before opening the PR. A PR with red CI is not done; read only the failing log lines.
- Run tests, typecheck and builds through a `model: haiku` subagent that reports only pass / fail and error lines
  (this rule is the request to use one). Run git, gh and other short commands directly.
- By-eye, screenshot and CDP checks: one pass, repeated only if something changed.

## Git and issues
- Branches `feat/`, `fix/`, `docs/`, `chore/`, `ci/`, `refactor/`, `test/`; Conventional Commits (`feat: add rewind`).
- One issue per session; the PR that finishes it says `Closes #<n>`. Tick tasks in the issue. When done, don't suggest
  or start the next issue.
- New work is a new issue. No phases. Every issue gets both a label (`enhancement`, `bug`, `documentation`,
  `refactor`, ...) and a GitHub issue type: `Bug` (something broken), `Feature` (new app behaviour) or `Task`
  (everything else). `gh issue create --label <label>`, then set the type with
  `gh api -X PATCH "repos/{owner}/{repo}/issues/<n>" -f type=<Type>`.

## Coding rules
- TypeScript strict; no `any` across IPC. All IPC channels and payloads are typed in `src/shared/`.
- Renderer never touches Node / Electron directly; everything goes through preload.
- Pass every SDK `query()` option that matters explicitly (ARCHITECTURE "Session options").
- Build the SDK child env from `process.env`, never a bare object: it may replace the whole env.
- Small files, one concern per module. Tests next to code as `*.test.ts`.

## Security rules
- `contextIsolation: true`, `sandbox: true`, `nodeIntegration: false`, strict CSP, no remote content.
- Claude Markdown: raw HTML off and sanitized. Links only via `shell.openExternal` after an `http(s)` check.
- API keys only in `safeStorage`; never logged, in IPC responses or committed. A pre-commit hook blocks staged
  `sk-ant-` strings; don't bypass it.
- Never commit or push secrets, `.env` files, tokens, credentials or personal data (private keys, other people's
  data, saved chats or logs). Check staged files before every commit. The user's GitHub email and Windows username
  are fine to show.
- Local login is a supported login for anyone, using their own local Claude login, alongside the API key. Nothing to
  remove before the repo goes public. There is no compile-time flag; every build has it.
- Never write into other repos' `.claude/` folders. The only Claude setting the hub writes is its own hook entry in
  user-level `~/.claude/settings.json`, only while the user has it on (default off): back up first, never touch other
  entries or an unreadable file, remove cleanly. Test on a scratch copy (`HUB_CLAUDE_SETTINGS`, dev only).
- Logs in `~/.claude/projects` are read-only; content is only shown, never stored or sent.

## Project-scoped tooling
Every skill, plugin, MCP server or tool for this project stays in this folder; nothing in `~/.claude`, no global npm.
Skills: `.claude/skills/`; MCP: `.mcp.json`; plugins and permissions: `.claude/settings.json`. Dev tools are
`devDependencies` run via npm scripts or `npx`. Git hooks use `simple-git-hooks`.
