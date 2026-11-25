# Phase 42: Shard Live2D walk

Goal: Shard's legs really move when walking and running.

Limit: the current model faces front only.
Reference: `art-src/ai/ai-walk.jpg`. Method: `docs/live2d-pet-workflow.md`.

## Cubism FREE limits (stay on FREE; PRO is a paid alternative, not planned)
30 parameters (27 used at last count), 100 meshes (28), 50 deformers (25), 2 parameters per object, one 2048 texture.

## Tasks
- [ ] First, choose the walk view with the user:
  - Default (cheap, current rig): front-view step, alternate legs lift and foreshorten
  - Alternative: a 3/4 walking model built from the 3/4 figure already in `shard-sheet-v2.jpg`, mirrored by `facing`.
    A real stride and not front-only, but a whole second rig; it needs the model-per-pose loader of phase 43 (do that
    loader first). If chosen, rewrite the rig and export tasks below
- [ ] Copy the working rig `shard_front0.cmo3` before editing (`art-src/` is gitignored: it exists only on this PC)
- [ ] Check which template parameters have no keys (candidates: Cheek, Eye L/R Smile, Brow X / Angle / Form, Body X/Y);
  delete unused ones only as needed to free slots
- [ ] `split_shard.py`: `legs_L/R`, `boots_L/R`, thighs filled under the coat and body
- [ ] Rig one `ParamWalk` (-1 one leg up, 0 stand, 1 other leg up) on per-leg deformers; check the 2-parameter cap and
  that the atlas still fits at an acceptable scale
- [ ] Export as SDK 4.0, copy `.moc3` + texture to `resources/live2d/shard/` and `shard-pet/model/`
- [ ] `live2d.ts`: drive `ParamWalk` from the walk clip (run rate 1.7); reduce the walk sway and bob of `clipMotion` for
  Live2D models with legs so motion is not doubled (strips keep it). Gate per character: Volt keeps today's behaviour. Tests

## Files
`art-src/shard-layers/split_shard.py`, `resources/live2d/shard/`, `shard-pet/model/`, `src/shared/live2d.ts` (+ test),
`src/renderer/src/mascot/live2d/live2dPlayer.ts`, `src/renderer/src/mascot/SpriteMascot.tsx`

## Done check
- [ ] Walk and run in the roaming layer and pet stroll, both facings: legs alternate, no holes at hips or boot tops
- [ ] Idle, gaze, blink and hit-test unchanged; Volt unchanged
- [ ] typecheck and tests green, workflow doc updated with what worked
