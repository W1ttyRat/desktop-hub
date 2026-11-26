# Phase 52: Nyx Live2D perch

Goal: phase 43 for Nyx: a seated model for `perch` and `perch_music`.
Art: the seated image from phase 49. Method: "Seated model" sections in `docs/live2d-pet-workflow.md`.

## Tasks
- [x] `art-src/nyx-layers/split_nyx_sit.py` -> `nyx_sit.ora`: ledge keyed out, tails, two legs, skirt, torso, head,
  mouth, lids; check how the long sleeves and tails behave at the edge
- [x] Rig `nyx_sit.cmo3` with `ParamLegSwing`; export to `resources/live2d/nyx-sit/nyx-sit.moc3`
- [x] `live2d.ts`: add `nyx-sit` with its seat row and height. Tests

## Files
`src/shared/live2d.ts` (+ test), `src/renderer/src/mascot/live2d/`, `resources/live2d/nyx-sit/`

## Done check
- [ ] Real window-edge perch in the pet window: seat rests on the edge, nothing clipped, seated hit-test works
- [x] typecheck, tests and packaged build green; docs updated

Checked in dev (2026-11-26): dropped onto a real window she perched with the seat row on its top edge (within 2 px by
window position), the whole figure fits the pet window, and the hit-test finds face, torso, tails and both legs below
the seat but not the gap between the legs or the empty corners. Open, by hand: the same by eye on screen (also with
music) and the packaged run.
