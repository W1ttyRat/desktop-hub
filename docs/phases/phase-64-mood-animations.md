# Phase 64: Better happy and worried animations

Goal: happy and worried read as emotions, not as a jump and a shake.

## Tasks
- [x] Combine the face, brow, eye, head, hair and body parameters the Live2D models already have, with timing
      (anticipation, settle) instead of a constant whole-figure loop
- [x] Small effects: sparkles or hearts for happy, a sweat drop or question marks for worried (share the effects module
      from phase 63)
- [x] About two variants each so repeats differ; review sad and think the same way
- [x] Calm mode stays quiet; drawn styles get the effects and toned-down motion
- [x] No new art layers or Cubism rigging (arm poses are out of scope)

## Files
`src/shared/live2d.ts`, `sprites.ts`, `src/renderer/src/mascot/live2d/live2dPlayer.ts`, `SpriteMascot.tsx`, effects
module

## Done check
- [x] All three characters checked with the phase 60 buttons
- [x] typecheck and tests green; docs updated
