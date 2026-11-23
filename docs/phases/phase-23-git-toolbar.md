# Phase 23 — Git toolbar on the project page

**Goal:** IDE-style git buttons on the project page (similar in idea to VS Code / IntelliJ, own HUD look).

## Tasks
- Toolbar/nav: changes, commit, pull, push, fetch, branch (switch / new / delete), stash, log
- Changes view: changed files with stage/unstage per file, simple diff view
- Commit box with "write message with Claude" (one-shot over the staged diff, user edits before commit)
- Run git through `execFile` (no shell), one module in main; errors shown as-is
- Confirm before destructive actions (force push, branch delete, discard changes); never auto-push
- Refresh the phase 11 dashboard after each action

## Files touched
`src/main/` (git actions module), `src/shared/ipc.ts`, `src/preload/`, `src/renderer/src/hud/` (project page)

## Done check
- [x] Stage, commit, branch, stash, pull and push work on a test repo
- [x] Claude commit message is generated from the staged diff and editable
- [x] Destructive actions ask first
- [x] Vitest for git output parsers (status, branch, log) against a temp repo; typecheck
