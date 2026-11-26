# Phase 45: Volt Live2D hand check

Goal: phase 41 for Volt. Start after phases 41-44.

## Tasks
- [x] Pre-check what can be driven over CDP in an isolated dev instance
- [ ] Run the checklist in `phase-41-shard-live2d-check.md` with Volt set to `live2d` (by hand, signed-in app)
- [ ] Extra for Volt: at the gaze limits (17 / 14 degrees) no lash specks; Angle Z and drags uncover no jagged hair
  behind the sleeves (CDP pre-check below)
- [ ] Fix failures (one commit per fix); re-check Shard if shared code changed (CDP faults fixed, see below; the hand check may find more)

## Files
Same as phase 41.

## Done check
- [ ] Every criterion passes by hand or is logged as a known limit
- [x] typecheck and tests green (606)
- [ ] The open by-hand box in `phase-40-live2d-style.md` ticked

## Pre-check results (2026-11-26)
Isolated dev instance, not signed in, pet window only, inputs forced over CDP, canvas drawn at 3x. Still frames.
- Gaze: all four sides and diagonals, both facings. Dotted outlines and dash fragments showed around the eyes and brows.
- Drags (faked `window.screenX` / `screenY`): flat-ended strips of hair came out beside the sleeves when a pigtail
  swung out. With gaze at the limit over one sway period, no gaps seen at full-figure size (not zoomed).
- Pose switching (stand, sleep, perch, perch_music, laydown, laydown_sleep, walk both ways, wave, dance, dangle, happy,
  talk): no blank frames. Sleep and perch show the Illustrated strip; standing vs sleep strip: bottom within 1 px,
  feet middle within 0.5 px (232 px wide canvas). `perch_music`, `laydown` and `laydown_sleep` have no Volt strip, so
  the standing model draws them upright (phases 47 and 48); `laydown_sleep` has its eyes closed.
- Console: no errors or warnings logged after the harness was installed (model load itself was not captured).
- Not driven: real cursor gaze, real drag, click, click-through, perch on a real window edge, a real nap, the roaming
  layer and Mascot panel, a packaged run.

Fixed in the texture (`scripts/clean-volt-texture.py`; no code or rig change, so Shard was not re-checked):
1. Specks: the layer split had left outlines of bangs, brows and lashes on the face, eye-white and lash pieces.
2. Jagged hair: flat-ended filler stubs on both pigtails.

Known limits (art, would need a new layer split):
- A few dots beside the brows at the gaze limits (the brows were not cleaned).
- Thin hair slivers by the sleeve's top pocket and near the pigtail tips when a pigtail swings out.
- The eyelid crease above the eyes is fainter than before.
- `volt-pet/model/` still has the old texture; the script can be run on it too.
