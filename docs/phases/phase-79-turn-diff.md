# Phase 79: Changes after each turn

Goal: see what a turn changed right in the chat.

## Tasks
- [ ] After each turn, a "Files changed" card in the chat: file list with +/- counts, collapsed by default
- [ ] Inline diff per file (from the Edit / Write tool inputs, or `git diff` when the project is a repo)
- [ ] "Revert this file" (git restore, or the checkpoint from phase 76) with a confirm

## Files
`src/renderer/src/hud/Chat.tsx`, `toolReadout.ts`, `src/main/git/gitRun.ts`, `src/shared/git.ts`, `src/shared/ipc.ts`

## Done check
- [ ] A turn that edits two files shows both with correct diffs; revert restores one
- [ ] typecheck and tests green; docs updated
