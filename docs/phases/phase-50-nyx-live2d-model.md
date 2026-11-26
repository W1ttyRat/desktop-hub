# Phase 50: Nyx Live2D standing model

Goal: Nyx selectable as `live2d` like Shard and Volt (phase 40), in the roaming layer, Mascot panel and pet window.
Needs the art from phase 49. Method: `docs/live2d-pet-workflow.md` (Shard method plus "Second pass").
Cubism FREE limits: 30 parameters, 100 meshes, 50 deformers, one 2048 texture. No standalone `nyx-pet/` app.

## Tasks
- [x] `art-src/nyx-layers/split_nyx.py` -> `nyx_front.ora` -> Krita `.psd`: wide sleeves and twin tails as their own
  layers, halo as decided, hidden areas filled
- [x] Rig `nyx_front.cmo3` with the same parameter ids as the other standing models: gaze, blink, mouth and Mouth Form,
  brows, breath, hair; twin tails and sleeves move with the springs
- [x] Export as SDK 4.0 to `resources/live2d/nyx/`
- [x] `src/shared/live2d.ts`: add `nyx` to `LIVE2D_CHARACTERS`, her gains and turn limits; Mascot panel lists Live2D
  for her; update the code, tests and docs that assume Nyx has no model. Illustrated stays the fallback
- [x] Her calm, half-lidded look survives blink and mood changes

Result (2026-11-26): rig `art-src/nyx-layers/nyx_front.cmo3`; the sleeves swing on Hair Move Back and the halo bobs
with Breath. She walks with the standing model and perches with the Illustrated strip until phases 51-52.

## Files
`src/shared/live2d.ts` (+ test), `src/renderer/src/mascot/live2d/`, `resources/live2d/nyx/`, `src/renderer/src/mascot/README.md`

## Done check
- [ ] By eye in the Mascot panel, roaming layer and pet window: gaze, talk, moods, sleep, drag springs, no texture
  faults at the turn limits; switching and fallback work; pet hit-test matches the drawing
- [x] typecheck, tests and packaged build green; docs updated

Open: a faint grey rim shows along the crown when the head turns far or droops (smeared fill under the front hair; fix
in `split_nyx.py` and re-import). By hand: drag springs and the spoken mouth in motion, a real nap in the roaming
layer, the perch strip on a window edge, pet click-through beside her body, and a run of the packaged app.
