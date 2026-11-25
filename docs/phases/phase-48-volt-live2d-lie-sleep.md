# Phase 48: Volt Live2D lie down and sleep

Goal: phase 44 for Volt, using the lying option chosen there.
Art: `art-src/ai/volt-ai-sleep.jpg` is a standing pose with closed eyes; there is no lying-down art.

## Tasks
- [ ] `sleep`: standing model, eyes closed; check that closed eyes look right on Volt's rig
- [ ] Lying pose as in phase 44 (tune angle, anchor and long hair; for option B add `volt-lie/`)
- [ ] Remove strip use for Volt; delete the per-character strip gate if nothing needs it; tests

## Files
`src/shared/live2d.ts` (+ test), `src/renderer/src/mascot/live2d/`; for B also `resources/live2d/volt-lie/`

## Done check
- [ ] Nap, lie down, lie asleep and wake in the pet window and roaming layer: no strip, no clipping, no jump
- [ ] Both characters re-checked once; typecheck, tests and packaged build green; docs updated
