# Phase 43: Shard Live2D perch

Goal: Shard sits on edges as a Live2D model (`perch`, `perch_music`) with moving legs, not as the Illustrated strip.

Approach: a second, seated model. It keeps each rig inside the FREE limits and leaves the standing rig alone.
Art: `art-src/ai/ai-perch.jpg` (same outfit as the Live2D sheet; not `shard-perch.jpg`, which differs). Pick one calm
frame and erase the drawn ledge bar. Check the resolution first (one figure is only about 500 px wide in a 3168 px
sheet). Do not count on new AI art (Gemini refused or failed before).

## Tasks
- [x] Layer split for the seated pose; hidden areas filled (`art-src/shard-layers/split_shard_sit.py`, frame 3 of the
  sheet, no mirroring: the hair lock is on the same side as on the standing model)
- [x] Rig `shard_sit.cmo3`: blink (lid layers), Mouth Open, Angle X/Y (one head warp) and Angle Z, Breath, new
  `ParamLegSwing` (one warp per leg). No eyeball, brow or mouth-form keys: the head is one layer
- [x] Export to `resources/live2d/shard-sit/` (SDK 4.0)
- [x] Code: `modelFor` is a per-character clip table (`live2d.ts`)
- [x] Seat anchored on `PERCH_SEAT_FRAC` (`placeModel`); the seated model gets no whole-body motion
- [x] `usesStrip` is per character; Shard shows the perch strip only until the seated model is ready, or if it fails
- [x] Glitch on the stand / sit swap; all of a character's models are preloaded
- [x] Music: legs swing and head nods at a fixed 1.7 beats per second. Tests

## Files
`art-src/shard-layers/`, `resources/live2d/shard-sit/`, `src/shared/live2d.ts` (+ test),
`src/renderer/src/mascot/live2d/live2dPlayer.ts` (+ test), `src/renderer/src/mascot/SpriteMascot.tsx`

## Done check
- [ ] Perch on a real window edge and a HUD panel: seat on the edge, rides along, falls when the window closes
- [ ] Gaze, blink, talk and hit-test work seated; Volt unchanged; packaged build checked
- [x] typecheck and tests green (596), docs updated

Live check 2026-11-26 (`npm run dev`, pose forced on the Home mascot): the seated model draws; head follows a look to
both sides, closed eyes, open mouth, leg swing and head tilt with `perch_music` all show. Not checked: perching on a real
window edge (seat position, ride-along, fall), seated hit-test, Volt by eye, a run of the packaged app
(`electron-vite build` does include the model files). The HUD roaming layer never uses the perch pose (it only stands,
thinks and waves on panels), so the "HUD panel" half of the first check has nothing to show.

For the hand check: the pet needs free screen above the edge of 0.8 x her height. The only window tried sat too high for
the medium pet, so move the window well down first. The pet window also showed only after a maximized window (Cubism)
was minimized; cause not examined.

Known limit: the seated head is about a fifth smaller than the standing one. The space below the seat limits the figure
to 0.79 of the canvas; matching sizes needs a higher `PERCH_SEAT_FRAC`, which also moves the strips and the pet seat.
