# Phase 44: Shard Live2D lie down and sleep

Goal: `sleep`, `laydown` and `laydown_sleep` are all drawn properly by Live2D.

Art: `art-src/ai/ai-sleep.jpg` is a standing pose with closed eyes. There is no lying-down art, and `laydown` /
`laydown_sleep` are not packed and `clipMotion` has no case for them, so today they show the standing model upright
and still.

## Tasks
- [x] `sleep`: standing model, eyes closed (already in `Live2dMotion`), slow breath, drooping head; stop using the strip
- [x] Close the eyes for `laydown_sleep`: `Live2dMotion.step` closes them only for state `sleeping` or pose `sleep`
- [x] Choose the lying pose with the user, from a quick mock of each:
  - A (default, cheap): the standing or seated model tilted / settled with eyes closed, no new art
  - B: a third model `shard-lie/`, only if good lying art can be made first
- [x] Build the chosen option: anchor on the ground line, canvas fit (a lying figure is wide), transitions and `wake`,
  hit-test through the rotation
- [x] Update `usesStrip` and tests

## Files
`src/shared/live2d.ts` (+ test), `src/renderer/src/mascot/live2d/live2dPlayer.ts`,
`src/renderer/src/mascot/SpriteMascot.tsx`; for B also `live2d/loadModel.ts` and `resources/live2d/shard-lie/`

## Done check
- [ ] Nap, lie down, lie asleep and wake in the pet window and roaming layer: no strip, no clipping, no jump
- [ ] Shard never shows an Illustrated strip in `live2d` style (except on load failure); Volt unchanged
- [x] typecheck and tests green (606), docs updated

Chosen: A, as the standing model laid flat with the head to the left (the user saw the mock and left the pick to Claude;
the seated model slumped on the ground did not read as lying). It is about 2/3 of the standing size, to fit the canvas
width. `lieMotion` and `Live2dMotion.lie` in `live2d.ts`. The lift uses the corners of the figure box, so halfway down
she hovers a little above the ground.

Live check 2026-11-26 (`npm run dev`, poses forced over the debug port): standing, asleep, mid lie-down and lying draw
without a strip or clipping in the Home mascot and the pet window (lying also with facing left); the HUD hit area and
the pet's followed the turned figure. Mid get-up was seen on the Home mascot. Not checked: a real nap and wake by the
mouse, motion by eye (only still frames), zap while lying, Volt by eye, a packaged run.
The roaming layer naps with the standing `sleep` pose only (`roam.ts`), so it has no lying down to show; its nap itself
was not watched either.
