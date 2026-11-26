# Phase 46: Volt Live2D walk

Goal: phase 42 for Volt. Read `phase-42-shard-live2d-walk.md` and the notes it added to the workflow doc.
Reference: `art-src/ai/volt-ai-walk.jpg`. Use the walk view chosen in phase 42; if it was the 3/4 model, build it from the
3/4 figure in `volt-sheet-d.jpg` instead of following the rig tasks below.

## Tasks
Phase 42 chose the 3/4 model, so these replace the `volt2.cmo3` / `split_volt_v2.py` / `volt-pet/` tasks. The standing
rig and `volt-pet/` (it has no walking) are not changed.
- [x] `art-src/volt-layers/split_volt_walk.py` -> `volt_walk.ora`: mirrored 3/4 crop, near and far leg (sock and boot
  included) as separate layers, thighs filled under the skirt, pigtails as their own layer behind the body
- [x] Rig `volt_walk.cmo3` (gitignored, only on this PC), the same way as `shard_walk.cmo3`. Within the FREE limits:
  7 meshes, 29 parameters, one 2048 texture
- [x] Export as SDK 4.0 to `resources/live2d/volt-walk/` (`volt-walk.moc3`, `texture_00.png`). Do not run
  `clean-volt-texture.py` on it: its boxes are for the standing atlas
- [x] `live2d.ts`: Volt walks on `volt-walk` (the bob-only leg gate then applies); her swing is 0.55 walking and 0.85
  running (legs about 18% longer than Shard's for the same height; calculated, sliding not judged by eye). Tests

## Files
`art-src/volt-layers/split_volt_walk.py`, `resources/live2d/volt-walk/`, `src/shared/live2d.ts` (+ test)

## Done check
- [ ] Walk and run in the roaming layer and pet stroll, both facings: legs alternate, no holes at skirt or boot tops
- [ ] Idle, gaze, blink and hit-test unchanged; Shard unchanged
- [x] typecheck and tests green (607), docs updated

Live check 2026-11-26: the user saw her walk in an isolated dev instance. Pet stroll, run, each facing, holes in the
running app, idle, gaze, blink and hit-test were not checked one by one. In the Cubism editor, both swing extremes showed
no holes at the skirt hem.
