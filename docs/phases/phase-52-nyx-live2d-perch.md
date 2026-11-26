# Phase 52: Nyx Live2D perch

Goal: phase 43 for Nyx: a seated model for `perch` and `perch_music`.
Art: the seated image from phase 49. Method: "Seated model" sections in `docs/live2d-pet-workflow.md`.

## Tasks
- [ ] `art-src/nyx-layers/split_nyx_sit.py` -> `nyx_sit.ora`: ledge keyed out, tails, two legs, skirt, torso, head,
  mouth, lids; check how the long sleeves and tails behave at the edge
- [ ] Rig `nyx_sit.cmo3` with `ParamLegSwing`; export to `resources/live2d/nyx-sit/nyx-sit.moc3`
- [ ] `live2d.ts`: add `nyx-sit` with its seat row and height. Tests

## Files
`src/shared/live2d.ts` (+ test), `src/renderer/src/mascot/live2d/`, `resources/live2d/nyx-sit/`

## Done check
- [ ] Real window-edge perch in the pet window: seat rests on the edge, nothing clipped, seated hit-test works
- [ ] typecheck, tests and packaged build green; docs updated
