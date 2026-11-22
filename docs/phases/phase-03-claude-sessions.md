# Phase 3 — Claude sessions

**Goal:** full Claude sessions per project in tabs.

## Tasks
- `sessionManager.ts`: per-tab queue → async-generator prompt → `query()` with explicit options (ARCHITECTURE)
- Chat panel: Markdown/code rendering (raw HTML off, sanitized), tool-call display
- Stop/interrupt, model selector (`setModel()` on the live query), `/command` input
- Cost per session (`total_cost_usd` from the result message)
- Sessions index `{ sessionId, cwd, title, lastUsed }`; resume with same `cwd`; explain failure if folder moved
- Process cleanup on tab close and app quit
- Vitest: sessionManager with a mocked SDK

## Files touched
`src/main/claude/sessionManager.ts`, `src/main/claude/README.md`, `src/main/store/*`, `src/shared/*`,
`src/preload/index.ts`, `src/renderer/src/hud/{Tabs,Chat}*`

## Done check
- [ ] Read a file in a project; restart and resume
- [ ] Session sees the project's CLAUDE.md, global `~/.claude/CLAUDE.md` and MCP servers
- [ ] Closing tabs leaves no orphaned processes (Task Manager)
