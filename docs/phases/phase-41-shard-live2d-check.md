# Phase 41: Shard Live2D hand check

Goal: confirm the phase 40 behaviour for Shard in the signed-in app and fix what fails, before new rig work builds on it.
Order: 41-44 are Shard, 45-48 repeat them for Volt. One phase per session.

## Tasks
- [x] Pre-check what can be driven over CDP in an isolated dev instance (state and pose switching, console errors)
- [ ] By hand with the user (signed-in app, Shard set to `live2d`, pet window), pass criteria:
  - Gaze: head and irises follow the cursor on all four sides of the pet, also when she faces left; no gaps or lash specks
  - Drag springs: moving the pet window makes hair and coat lag, then settle; nothing sticks at a limit
  - Click and drag: click reacts and restores the HUD as before; press-and-drag moves her; clicks on empty pixels pass through
  - Perch / sleep switching: perch on a window edge, wake, nap; each switch to and from the Illustrated strip has no
    blank frame, wrong size or jump of the feet / seat
- [ ] Fix failures (one commit per fix); record anything left as a known limit

## Files
`src/shared/live2d.ts` (+ test), `src/renderer/src/mascot/live2d/`, `src/renderer/src/mascot/SpriteMascot.tsx`,
`src/renderer/src/mascot/petHit.ts`

## Done check
- [ ] Every criterion above passes by hand, or is logged as a known limit
- [ ] typecheck and tests green; result for Shard noted in `phase-40-live2d-style.md`

## Pre-check results (2026-11-25)
Isolated dev instance, not signed in, poses and gaze sent to the pet window over CDP.
- Pose switching (stand, perch, laydown, laydown_sleep, walk, dangle, back): no blank frames after the fixes.
  Standing and perched bounds match the Illustrated style within 2 px (the seated strip is shorter by design).
- Gaze: follows on all four sides, also mirrored. One capture had a thin horizontal line at the chin; it did not come
  back in two repeats, probably a random glitch slice. Watch for it by hand.
- Not driven: real cursor gaze, hair and coat during a real drag, click, click-through, perch on a real window edge,
  a real idle nap.

Fixed (one commit each):
1. Springs stayed at the limit for about 0.75 s after a drag ended.
2. Zap jumps, and window moves made while a strip was shown, swung the hair as if dragged.
3. With Live2D selected, a seated strip was only loaded on first use; the model now stays until it is ready.
4. Eyes stayed open during a nap (`laydown_sleep`).
