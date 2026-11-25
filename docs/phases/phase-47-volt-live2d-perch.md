# Phase 47: Volt Live2D perch

Goal: phase 43 for Volt. The pose-model code already exists, so this is mostly art and rig.
Art: `art-src/ai/volt-ai-perch.jpg` (matches `volt-sheet-d.jpg`; erase the ledge; figures are small, check resolution).

## Tasks
- [ ] Layer split and rig for the seated pose (twin tails and the skirt over the ledge need their own layers)
- [ ] Export to `resources/live2d/volt-sit/`; enable it in the model choice and `usesStrip`; tune seat anchor and gains
- [ ] `perch_music` on the seated model; tests

## Files
`art-src/volt-layers/`, `resources/live2d/volt-sit/`, `src/shared/live2d.ts` (+ test)

## Done check
- [ ] Perch on a real window edge and a HUD panel: seat on the edge, rides along, falls when the window closes
- [ ] Gaze, blink, talk and hit-test work seated; Shard unchanged; packaged build checked
- [ ] typecheck and tests green, docs updated
