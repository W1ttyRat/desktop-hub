# Decisions log

Short entries, newest at the bottom. Format: date — decision — why.

- 2026-11-22 — Electron + React + TS via electron-vite; electron-builder for packaging. — See PLAN.md.
- 2026-11-22 — Claude engine = `@anthropic-ai/claude-agent-sdk` in main, one streaming-input `query()` per tab. — Needed for follow-ups, `interrupt()`, `setPermissionMode()`, `canUseTool`.
- 2026-11-22 — Auth: (a) API key in `safeStorage` (supported); (b) this machine's Claude Code login, personal use only, behind compile-time `ALLOW_LOCAL_LOGIN` (on for `dev` and `build:personal`, off for `build:public`). — SDK terms don't allow third-party apps to offer claude.ai login.
- 2026-11-22 — "Always allow" rules live in the hub's own store per project path as `{ toolName, ruleContent? }`, converted to `allowedTools` strings at session start; never written into other repos' `.claude/`. — Keeps target repos clean.
- 2026-11-22 — Child env always built from `process.env`; mode (b) strips `ANTHROPIC_API_KEY`/`ANTHROPIC_AUTH_TOKEN`. — A stray env key must not override the login.
- 2026-11-22 — Pre-commit hook via `simple-git-hooks` blocks staged `sk-ant-` strings. — Project-local tooling, no global installs.
