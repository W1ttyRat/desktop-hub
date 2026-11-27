# Phase 76: Rewind

Goal: undo a session back to an earlier message, files included.

## Tasks
- [ ] Turn on SDK file checkpointing (`enableFileCheckpointing`, see the SDK docs) and keep the checkpoint id per user
      message
- [ ] "Rewind to here" on a user message: choose chat only, files only, or both; confirm; then restore
      (`rewindFiles`) and fork or trim the conversation
- [ ] Explain that only edits made through Claude's file tools are restored, not shell command side effects

## Files
`src/main/claude/sessionManager.ts`, `mapMessage.ts`, `src/renderer/src/hud/Chat.tsx`, `chatState.ts`,
`src/shared/ipc.ts`, `docs/ARCHITECTURE.md` (Session options)

## Done check
- [ ] Three edits over three turns, rewind to turn 1: files and chat match turn 1
- [ ] typecheck and tests green; docs updated
