# Phase 47: Volt Live2D perch

Goal: phase 43 for Volt. The pose-model code already exists, so this is mostly art and rig.
Art: `art-src/ai/volt-ai-perch.jpg` (matches `volt-sheet-d.jpg`; erase the ledge; figures are small, check resolution).

## Tasks
- [x] Layer split and rig for the seated pose (twin tails and the skirt over the ledge need their own layers)
- [x] Export to `resources/live2d/volt-sit/`; enable it in the model choice and `usesStrip`; tune seat anchor and gains
- [x] `perch_music` on the seated model; tests

## Files
`art-src/volt-layers/`, `resources/live2d/volt-sit/`, `src/shared/live2d.ts` (+ test)

## Done check
- [ ] Perch on a real window edge and a HUD panel: seat on the edge, rides along, falls when the window closes
- [ ] Gaze, blink, talk and hit-test work seated; Shard unchanged; packaged build checked
- [x] typecheck and tests green (609), docs updated

Built from frame 1 of the sheet (`art-src/volt-layers/split_volt_sit.py`, rig `volt_sit.cmo3`). `usesStrip` needed no
change: it follows the clip table. Gains are Volt's standing ones; the rig tilts the head 6 degrees at Angle Z 30.

Live check 2026-11-26 (isolated dev instance, `drawLive2d` called over the debug port): seat on the perch line; gaze to
both sides, closed and open eyes, talking mouth and the `perch_music` leg swing draw; `live2dHit` is true on the chest
and a boot and false beside her; Shard's seated model still draws and hit-tests. `electron-vite build` includes the
model. Not checked: a real window edge (seat position, ride-along, fall), a HUD panel, the pet window's click-through,
and a run of the packaged app.
