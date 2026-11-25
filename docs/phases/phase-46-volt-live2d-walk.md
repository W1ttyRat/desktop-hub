# Phase 46: Volt Live2D walk

Goal: phase 42 for Volt. Read `phase-42-shard-live2d-walk.md` and the notes it added to the workflow doc.
Reference: `art-src/ai/volt-ai-walk.jpg`. Use the walk view chosen in phase 42; if it was the 3/4 model, build it from the
3/4 figure in `volt-sheet-d.jpg` instead of following the rig tasks below.

## Tasks
- [ ] Copy `volt2.cmo3` before editing (gitignored, only on this PC); count parameters, meshes and deformers
  against the FREE limits in phase 42
- [ ] `split_volt_v2.py`: per-leg layers (legs, socks, boots), thighs filled under the skirt
- [ ] Rig `ParamWalk`; keep skirt and jacket seams closed during the step
- [ ] Export to `resources/live2d/volt/` and `volt-pet/model/`; turn on the leg gate for Volt; tests

## Files
`art-src/volt-layers/split_volt_v2.py`, `resources/live2d/volt/`, `volt-pet/model/`, `src/shared/live2d.ts` (+ test)

## Done check
- [ ] Walk and run in the roaming layer and pet stroll, both facings: legs alternate, no holes at skirt or boot tops
- [ ] Idle, gaze, blink and hit-test unchanged; Shard unchanged
- [ ] typecheck and tests green, docs updated
