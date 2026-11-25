# Phase 43: Shard Live2D perch

Goal: Shard sits on edges as a Live2D model (`perch`, `perch_music`) with moving legs, not as the Illustrated strip.

Approach: a second, seated model. It keeps each rig inside the FREE limits and leaves the standing rig alone.
Art: `art-src/ai/ai-perch.jpg` (same outfit as the Live2D sheet; not `shard-perch.jpg`, which differs). Pick one calm
frame and erase the drawn ledge bar. Check the resolution first (one figure is only about 500 px wide in a 3168 px
sheet). Do not count on new AI art (Gemini refused or failed before).

## Tasks
- [ ] Layer split for the seated pose; hidden areas filled
- [ ] Rig: face parameters as in the standing model (same ids), hair, breath, a leg swing parameter
- [ ] Export to `resources/live2d/shard-sit/` (sibling folder: the glob in `loadModel.ts` is one level deep)
- [ ] Code: choose the model by character + pose (`loadModel` hardcodes `<char>/<char>.moc3`, `figures` is keyed by
  character); the shared WebGL renderer stays
- [ ] Anchor the seated model's seat on `PERCH_SEAT_FRAC` (`placeFigure` only places feet on `GROUND`)
- [ ] `usesStrip` becomes per character: Shard stops using the `perch` strip; Volt still uses it. `perch_music` has no
  strip (today: standing model with `clipMotion`), so point it at the seated model too
- [ ] Glitch on the stand / sit swap; preload the seated model so there is no blank frame; Illustrated strip on load failure
- [ ] Music: legs swing and head bobs on the beat. Tests

## Files
`art-src/shard-layers/`, `resources/live2d/shard-sit/`, `src/shared/live2d.ts` (+ test),
`src/renderer/src/mascot/live2d/loadModel.ts`, `src/renderer/src/mascot/live2d/live2dPlayer.ts`,
`src/renderer/src/mascot/SpriteMascot.tsx`

## Done check
- [ ] Perch on a real window edge and a HUD panel: seat on the edge, rides along, falls when the window closes
- [ ] Gaze, blink, talk and hit-test work seated; Volt unchanged; packaged build checked
- [ ] typecheck and tests green, docs updated
