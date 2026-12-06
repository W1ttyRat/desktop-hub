# mascot

Original holographic mascots Shard, Volt and Nyx (soft-anime netrunners).

## Art and clips
- Illustrated art is Gemini sheets packed by `npm run pack:ai`, baked into Smooth and Pixel strips by
  `npm run bake:styles` (listed in `resources/mascot/baked.json`). `spritePlayer.ts` plays the strips; only the glitch /
  zap effects are drawn live. The canvas is wider than the figure box by `CANVAS_BLEED` per side (negative margins), so
  tilted hair is not cut.
- `characters.ts` picks the character, `artStyle.ts` the style per character (Illustrated / Smooth / Pixel / Live2D).
  `pictureLayout.ts` (tested) places the figure and hit-tests alpha.
- New clip: add a `ClipSpec` to `CLIP_SPECS` (`src/shared/mascot/sprites.ts`), add its sheet rows to `scripts/pack-ai-art.ts`,
  map it in `clipFor` if states should pick it, run `npm run pack:ai -- --char=<id>`, then `npm run bake:styles`.
  Characters without art for a clip borrow the idle strip with `clipMotion`.
- Desktop body clips: `perch` / `perch_music` (seated; hip at `PERCH_SEAT_FRAC` of the cell, anchor is the feet line),
  `dangle`, `tossed`, `land`, `laydown` (once) / `laydown_sleep` (loop), `dance`, `arrive` / `leave`. In the pet window
  main forces the pose (`pet:pose`). The HUD uses only the media ones: while something plays (`pet:media`),
  `presentMedia` turns a resting pose into `dance` / `perch_music` or `watch` / `perch_watch` (effects in `effects.ts`).

## Live2D
- `live2d/live2dPlayer.ts` (figure, blit, hit grid, fallback), `live2d/loadModel.ts` (Core, pixi, model; loaded on
  demand), parameters and model per clip in `src/shared/mascot/live2d.ts` (tested). Rig method: `docs/live2d-pet-workflow.md`;
  adding gestures: its "Improving a mascot's motion" (poses in `shared/mascot/live2dPose.ts`).
- One shared offscreen WebGL canvas per window, blitted by `SpriteMascot` where a strip would be drawn.
- Cubism Core is a plain `<script src>` from our bundle, loaded before the library (which throws without it). It is
  proprietary and tracked only while the repo is private (DECISIONS "Live2D").
- Model files live in `resources/live2d/<model>/` (after a Cubism re-export copy `<model>.moc3` and `texture_00.png`),
  found with `import.meta.glob(...?url)`, so a missing file is an empty glob. The settings object uses resolved URLs.
- `pixi-live2d-display` wrongly depends on `gh-pages`; `overrides` in package.json lifts it past the advisories.
- No Core, model or WebGL, or a load error: that character draws Illustrated, with one console warning and a panel hint.
- The pet hit-test reads a small alpha grid sampled about 5 times a second (`live2dHit`); the roaming layer uses box hit.
- No theme recolour, no per-joint physics beyond the springs.
- Known art limits (a fix needs a new layer split): Volt shows a few dots beside the brows at the gaze limits, thin hair
  slivers when a pigtail swings out and a faint eyelid crease. Faint leotard-edge lines show on Shard's
  swung thighs. Seated heads of Shard and Volt are smaller than standing ones.

## Character packs
- Format: `docs/live2d-pet-workflow.md` "Character packs". `shared/packs/` (manifest, built-ins as packs),
  `main/packs/` (disk, zip, export, IPC), `packs.ts` (list and rigs per window), `live2d/modelSource.ts`.

## Code
- `src/shared/mascot/mascot.ts`: input types and the pure `reduceMascot` reducer. `MascotController.ts` holds inputs;
  `director.ts` feeds it from session and app events, using `activityLayer.ts`, `breakReminders.ts`, `idleLife.ts`,
  `pettingDetector.ts` and `directorConfig.ts` (timings). `SpriteMascot.tsx` is the rAF canvas renderer.
- Blinking is owned by `Live2dMotion` (random, double, gaze shift, trigger); `idleLife.ts` does not blink.
- Triggers (`blink`, `poke`) are counters: the animation plays whenever the number changes. While `isTalking` without
  audio, `useFakeVisemes` randomises the mouth; spoken replies set `controller.externalVisemes`.
- `glitch.ts` (pure) + `glitchPaint.ts`: glitch on poke, mood change and rare idle bursts.
- `MascotDebugPanel.tsx` is the Mascot page with three designs; `page/` holds the cards and layouts.
- Speech bubble: `director.speak` -> `speaker.ts` (rate limit, bank line, optional fresh line) -> `SpeechBubble.tsx`.
  Lines and limiter in `src/shared/mascot/persona.ts`, fresh-line calls in `src/main/claude/persona.ts`.
- Roaming: `RoamLayer.tsx` is a click-through overlay walking panel edges (`shared/pet/roam.ts`); it reacts to `watchBus`
  and asks buttoned questions (`shared/mascot/ask.ts`, throttled by `askGate`).
- Moods: `shared/mascot/mood.ts`, three variants each of happy / worried / sad / think (face and head offsets, small body motion,
  effects). Calm mode keeps only a weaker face. Idle micro-gestures and reactions: `shared/mascot/micro.ts`.
- Signature effects (Shard crystals, Volt arcs, Nyx halo glow): `shared/mascot/signature.ts` + `signaturePaint.ts`, drawn
  after the figure and ignored by hit-tests. Off switch on the Mascot page; calm mode shows a still picture.
- Bond and head pats: `shared/mascot/bond.ts` + `bondStore.ts`. A press starting on the head strokes it and is not a click;
  leaving the head turns it into a drag. Mischief: `shared/pet/mischief.ts`, pranks in `main/windows/mischief.ts`
  (`HUB_MISCHIEF_S`, unpackaged only, shortens the gap for testing).
