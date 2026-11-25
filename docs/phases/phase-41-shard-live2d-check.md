# Phase 41: Shard Live2D hand check

Goal: confirm the phase 40 behaviour for Shard in the signed-in app and fix what fails, before new rig work builds on it.
Order: 41-44 are Shard, 45-48 repeat them for Volt. One phase per session.

## Tasks
- [ ] Pre-check what can be driven over CDP in an isolated dev instance (state and pose switching, console errors)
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
