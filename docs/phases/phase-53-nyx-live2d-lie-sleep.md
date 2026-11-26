# Phase 53: Nyx Live2D lie down and sleep

Goal: phase 48 for Nyx: `sleep`, `laydown` and `laydown_sleep` without strips (standing model laid flat, option A).

## Tasks
- [x] `sleep`: eyes closed, check on her rig
- [x] Lying pose with the shared `lieMotion`; tune only if the twin tails, sleeves or halo clip
- [x] Re-check all three characters once; tests

## Files
`src/shared/live2d.ts` (+ test), `src/renderer/src/mascot/live2d/`

## Done check
- [ ] Real nap, lie down, sleep and wake in the pet window and roaming layer: no strip, clipping or jump
- [x] typecheck, tests and packaged build green; docs updated

Built: no new lying code; the shared `lieMotion` fits her (tails, sleeves and halo stay inside). One tuning: asleep
her head hangs much less than the others' (`droop` per character), because a held dip past about -5 degrees showed
the crown rim.

Checked in dev (2026-11-26, isolated instance over the debug ports): `drawLive2d` frames of all three characters
(sleep, lie down, lying both ways, wake) with no strip and nothing outside the canvas; a pet window nap and wake with
the system idle time faked in the main process; the HUD preview and roaming layer asleep (set by the debug button).
Only the glitch effect reached the pet window's edges. Open, by hand: a real idle nap by eye and the packaged run.
