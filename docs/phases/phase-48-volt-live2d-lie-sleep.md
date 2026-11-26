# Phase 48: Volt Live2D lie down and sleep

Goal: phase 44 for Volt, using the lying option chosen there.
Art: `art-src/ai/volt-ai-sleep.jpg` is a standing pose with closed eyes; there is no lying-down art.

## Tasks
- [x] `sleep`: standing model, eyes closed; check that closed eyes look right on Volt's rig
- [x] Lying pose as in phase 44 (tune angle, anchor and long hair; for option B add `volt-lie/`)
- [x] Remove strip use for Volt; delete the per-character strip gate if nothing needs it; tests

## Files
`src/shared/live2d.ts` (+ test), `src/renderer/src/mascot/live2d/`; for B also `resources/live2d/volt-lie/`

## Done check
- [ ] Nap, lie down, lie asleep and wake in the pet window and roaming layer: no strip, no clipping, no jump
- [x] Both characters re-checked once; typecheck, tests and packaged build green; docs updated

Built: option A, as for Shard (the standing model laid flat, head to the left). Angle, anchor and hair needed no
Volt-specific tuning: the same `lieMotion` fits her, and her twin tails lie along the body. `usesStrip` is no longer
per character: a strip is only the stand-in for a seated model that is not ready.

Live check 2026-11-26 (isolated dev instance, driven over the debug ports):
- `drawLive2d` frames for both characters: asleep (eyes closed), mid lie-down, lying, lying facing left, mid wake and
  woken draw without a strip. In a canvas with a margin, Volt passed the side edge by at most 1 px, Shard by none.
  The largest change between two frames was 16 px, at the fastest part of the turn.
- Pet window: nap, lie-down, lying and wake with the pose sent from the main process.
- Walk and perch frames of both characters re-drawn once. Volt's seated boots reach the bottom row of the canvas.
- `build:public` passes after a fix in `scripts/build.mjs` (the installer step failed: electron-builder's cached
  CommonJS icon tool picked up the repo's `"type": "module"`). The packaged app loaded Volt's Live2D scripts and drew her
  standing in the pet window, with no warning in the replayed console.

Not checked: a real nap and wake (system idle, then the mouse), the roaming layer nap by eye (it uses the standing
`sleep` pose only), motion by eye (still frames only), the hit-test on lying Volt, sleep and lying in the packaged app.
