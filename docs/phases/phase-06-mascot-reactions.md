# Phase 6 — Mascot reactions

**Goal:** mascot reacts to the world; each sub-phase has its own debug toggle.

## Tasks
- 6a Claude activity: thinking, streaming, worried on permission, happy on done, sad on error (via `mascotBus`)
- 6b Your interactions: eye-follow, poke, drag, petting
- 6c Idle life: boredom, wandering, sleep
- 6d System events: time of day, notifications (git/build later)

## Files touched
`src/renderer/src/mascot/*`, `src/main/claude/sessionManager.ts` (event emission), `src/shared/mascot.ts`

## Done check
- [x] Each toggle independently enables/disables its reactions (Vitest per group)
- [ ] A real session drives 6a states end to end (tested with real event shapes; not driven live — open)
