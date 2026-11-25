# Phase 44: Shard Live2D lie down and sleep

Goal: `sleep`, `laydown` and `laydown_sleep` are all drawn properly by Live2D.

Art: `art-src/ai/ai-sleep.jpg` is a standing pose with closed eyes. There is no lying-down art, and `laydown` /
`laydown_sleep` are not packed and `clipMotion` has no case for them, so today they show the standing model upright
and still.

## Tasks
- [ ] `sleep`: standing model, eyes closed (already in `Live2dMotion`), slow breath, drooping head; stop using the strip
- [ ] Close the eyes for `laydown_sleep`: `Live2dMotion.step` closes them only for state `sleeping` or pose `sleep`
- [ ] Choose the lying pose with the user, from a quick mock of each:
  - A (default, cheap): the standing or seated model tilted / settled with eyes closed, no new art
  - B: a third model `shard-lie/`, only if good lying art can be made first
- [ ] Build the chosen option: anchor on the ground line, canvas fit (a lying figure is wide), transitions and `wake`,
  hit-test through the rotation
- [ ] Update `usesStrip` and tests

## Files
`src/shared/live2d.ts` (+ test), `src/renderer/src/mascot/live2d/live2dPlayer.ts`,
`src/renderer/src/mascot/SpriteMascot.tsx`; for B also `live2d/loadModel.ts` and `resources/live2d/shard-lie/`

## Done check
- [ ] Nap, lie down, lie asleep and wake in the pet window and roaming layer: no strip, no clipping, no jump
- [ ] Shard never shows an Illustrated strip in `live2d` style (except on load failure); Volt unchanged
- [ ] typecheck and tests green, docs updated
