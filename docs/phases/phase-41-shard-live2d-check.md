# Phase 41: Shard Live2D hand check

Goal: confirm the phase 40 behaviour for Shard in the signed-in app and fix what fails, before new rig work builds on it.
Order: 41-44 are Shard, 45-48 repeat them for Volt. One phase per session.

## Tasks
- [x] Pre-check what can be driven over CDP in an isolated dev instance (state and pose switching, console errors)
- [x] By hand with the user (signed-in app, Shard set to `live2d`, pet window), pass criteria:
  - Gaze: head and irises follow the cursor on all four sides of the pet, also when she faces left; no gaps or lash specks
  - Drag springs: moving the pet window makes hair and coat lag, then settle; nothing sticks at a limit
  - Click and drag: click reacts and restores the HUD as before; press-and-drag moves her; clicks on empty pixels pass through
  - Perch / sleep switching: perch on a window edge, wake, nap; each switch to and from the Illustrated strip has no
    blank frame, wrong size or jump of the feet / seat
- [x] Fix failures (one commit per fix); record anything left as a known limit

## Files
`src/shared/live2d.ts` (+ test), `src/renderer/src/mascot/live2d/`, `src/renderer/src/mascot/SpriteMascot.tsx`,
`src/renderer/src/mascot/petHit.ts`

## Done check
- [x] Every criterion above passes by hand, or is logged as a known limit
- [x] typecheck and tests green; result for Shard noted in `phase-40-live2d-style.md`

## Pre-check results (2026-11-25)
Isolated dev instance, not signed in, poses and gaze sent to the pet window over CDP.
- Pose switching (stand, perch, laydown, laydown_sleep, walk, dangle, back): no blank frames on a pose switch. Brief
  shrink-and-rebuild frames in some runs were stroll zaps. Changing the style to Illustrated gave 3 blank frames while
  its idle strip loaded for the first time; not fixed (not a perch / sleep switch).
- Console: no errors or warnings, except a React `createRoot` warning seen only in the dev run after file edits and a
  CDP reload.
- Standing, Live2D vs Illustrated idle (226 px wide canvas): top and bottom within 2 px; feet middle 104.5 vs 111-111.5,
  so Live2D stands about 7 px further left. Into the `sleep` strip (290 px wide canvas): same bottom, feet middle moves
  5 px (133.5 to 138.5). The seated strip is shorter, with the same bounds as in the Illustrated style. Judge by hand.
- Gaze: follows on all four sides, also mirrored. One capture had a thin horizontal line at the chin. 60 more frames
  (look down and nap, same facing) showed none; one showed the random glitch effect, which draws such edges.
- Not driven: real cursor gaze, hair and coat during a real drag, click, click-through, perch on a real window edge,
  a real idle nap.

Fixed (one commit each):
1. Springs stayed at the limit for about 0.75 s after a drag ended.
2. Zap jumps, and window moves made while a strip was shown, swung the hair as if dragged.
3. Preventive, from reading the code (not reproduced): a seated strip is only loaded on first use, so the model now
   stays until it is ready.
4. Eyes stayed open during a nap (`laydown_sleep`).

## Hand check result (2026-11-25)
Done by the user in the signed-in app: everything worked.
Known limit: perch shows the Illustrated art, not the Live2D model (seated model comes in phase 43).
