# Phase 51: Nyx Live2D walk

Goal: phase 42 for Nyx: her legs really move when walking and running.
View: second 3/4 walking model, mirrored to walk right (`facing = 1`). The phase 49 sheet is front only, so the art is
the 3/4 figure of the older `nyx-sheet.jpg`. Method: "Walking model" sections in `docs/live2d-pet-workflow.md`.

## Tasks
- [x] `art-src/nyx-layers/split_nyx_walk.py` -> `nyx_walk.ora`: near and far leg with sandals, thighs filled under
  the skirt, twin tails as a bottom layer that follows the head
- [x] Rig `nyx_walk.cmo3` with `ParamWalk` and `ParamStep`; export to `resources/live2d/nyx-walk/nyx-walk.moc3`
- [x] `live2d.ts`: add `nyx-walk` and her stride rates, matched to the roamer speeds (55 / 140 px/s). Tests

## Files
`src/shared/live2d.ts` (+ test), `src/renderer/src/mascot/live2d/`, `resources/live2d/nyx-walk/`

## Done check
- [ ] By eye in the roaming layer and pet stroll: walk and run without a jump on the model swap, feet do not slide badly
- [x] typecheck, tests and packaged build green; docs updated

Checked in dev (2026-11-26): standing and walking frames at walk and run rates have the same height, halo and ground
line; a roaming walk at 55 px/s uses the walking model with striding legs. Open, by hand: the same in motion (swap,
foot slide at your mascot size), a run in the roaming layer, the pet stroll and the packaged run.
