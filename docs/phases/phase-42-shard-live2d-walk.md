# Phase 42: Shard Live2D walk

Goal: Shard's legs really move when walking and running.

View (chosen by the user, 2026-11-25): a second, 3/4 walking model from the 3/4 figure in `art-src/ai/shard-sheet-v2.jpg`.
The figure there turns to the left; `facing = 1` walks right, so the art is mirrored in the split script.
Reference for the stride: `art-src/ai/ai-walk.jpg`. Method: `docs/live2d-pet-workflow.md`. The standing rig stays untouched.

## Cubism FREE limits (stay on FREE; PRO is a paid alternative, not planned)
30 parameters, 100 meshes, 50 deformers, 2 parameters per object, one 2048 texture. The walk model has its own budget.

## Tasks
- [x] Loader (pulled forward from phase 43): model id separate from the character (`shard`, `shard-walk`), one
  `Live2dMotion` per character shared by its models, walk model preloaded, standing model drawn while it loads or if it
  fails, glitch on the swap. Tests
- [x] `art-src/shard-layers/split_shard_walk.py` -> `shard_walk.ora` (`split_shard.py` and `shard_front0.cmo3` stay):
  mirrored 3/4 crop, near and far leg (boot included in the leg layer) as separate layers, thighs filled under the coat
  and leotard. Faint leotard-edge lines still show on swung thighs (barely visible at mascot size)
- [x] Rig `shard_walk.cmo3`: same parameter ids as the standing model for blink, eyes, hair, breath, Angle Z; new
  `ParamWalk` (swing, -1..1) on one rotation deformer per hip and `ParamStep` (lift, -1..1) on a warp per leg
  Done without hair and eyeball keys: the head is one layer
- [x] Export as SDK 4.0 to `resources/live2d/shard-walk/` (`shard-walk.moc3`, `texture_00.png`)
- [x] `live2d.ts`: `ParamWalk` / `ParamStep` from a stride phase (run rate 1.7), body bob locked to the stride; the
  `clipMotion` walk sway is replaced only when the walk model is the one drawn. Volt and strips keep today's motion. Tests
- [x] Compare stride length with the roamer speed (55 / 140 px/s) so the feet do not slide badly: calculated, walk
  swing 0.65, run 1.0. Matches roam size medium; large slides a little forward, small a little the other way. The pet
  (220-360 px figure, 60 px/s) will slide more. One walk seen after the change, sliding not judged by eye

`shard-pet/` is not changed: it has no walking.

## Files
`art-src/shard-layers/split_shard_walk.py`, `resources/live2d/shard-walk/`, `src/shared/live2d.ts` (+ test),
`src/renderer/src/mascot/live2d/loadModel.ts`, `src/renderer/src/mascot/live2d/live2dPlayer.ts`,
`src/renderer/src/mascot/SpriteMascot.tsx`

## Done check
- [ ] Walk and run in the roaming layer and pet stroll, both facings: she faces the way she moves, legs alternate, no
  holes at hips or boot tops, no size jump between the standing and walking model
- [ ] Idle, gaze, blink and hit-test unchanged; Volt unchanged
- [x] typecheck and tests green (591), workflow doc updated with what worked

Live check 2026-11-26 (`npm run dev`, size large, before the swing change): roaming walk in both facings, faces the way
she moves, no holes at hips or boot tops, no size jump, standing model and Volt code path unchanged by eye (Volt itself
not opened). Open: pet stroll (pet window did not show after minimizing), run speed not told apart from walk, hit-test and
gaze not clicked through. Seen: the long hair lock changes sides between the standing and walking model, because the
front view has it on one side and the mirrored 3/4 view on the other. User to decide if that is acceptable
