# mascot

Original holographic mascots Shard, Volt and Nyx (soft-anime netrunners). All art is Illustrated (Gemini sheets packed by `npm run pack:ai`) and baked into Smooth and Pixel strips (`npm run bake:styles`, listed in `resources/mascot/baked.json`). The player (`spritePlayer.ts`) plays the strips; nothing is drawn live except the glitch/zap effects. The canvas is wider than the figure box by `CANVAS_BLEED` per side (negative margins), so tilted hair is not cut.

**Characters and styles:** `characters.ts` picks Shard / Volt / Nyx, `artStyle.ts` picks Illustrated / Smooth / Pixel (and Live2D for all three) per character. `pictureLayout.ts` (tested) places the figure and hit-tests alpha.

**Live2D (phase 40):** `live2d/live2dPlayer.ts` (figure, blit, hit grid, fallback), `live2d/loadModel.ts` (Core, pixi, model; loaded on demand), parameters in `src/shared/live2d.ts` (tested). Files in `resources/live2d/`; after a Cubism re-export copy `<char>.moc3` and `texture_00.png` there.

**Adding a clip:** add a `ClipSpec` to `CLIP_SPECS` in `src/shared/sprites.ts` (frames, fps, loop), add its sheet rows to `scripts/pack-ai-art.ts`, map it in `clipFor` if states should pick it, run `npm run pack:ai -- --char=<id>` then `npm run bake:styles`. Characters without art for a clip borrow the idle strip with `clipMotion`.

- `src/shared/mascot.ts` — input types (state, emotion, isTalking, lookX/lookY, blink/poke counters,
  visemeIndex) and the pure `reduceMascot` reducer (tested).
- `MascotController.ts` — holds inputs, `dispatch(action)`, `subscribe`; `useMascotInputs` hook. Later phases feed it
  from session events (`director.ts`).
- `SpriteMascot.tsx` — rAF canvas renderer (sprite player), mouse look + click poke, reads colors from theme tokens.
- `glitch.ts` (pure, tested) + `glitchPaint.ts` — RGB-split + sliced-band glitch on poke, mood change and rare idle bursts; offscreen buffers only while active.
- `MascotDebugPanel.tsx` — the Mascot page with its three designs; `page/` holds the setting and test cards and the layouts.

Triggers (`blink`, `poke`) are counters: a renderer plays the animation whenever the number changes.
While `isTalking` with no real audio, `useFakeVisemes` randomises the mouth (debug panel). Phase 10: spoken replies set `controller.externalVisemes`; `useVoiceReplies` (hud/) dispatches `visemeIndex` from SAPI visemes and `director.setSpeaking` holds the `talking` state.

Persona bubble (phase 7): `director.speak` → `PersonaSpeaker` (`speaker.ts`: rate limit, bank line, optional fresh line via
`window.hub.persona.freshLine`) → `SpeechBubble.tsx`. Lines/limiter live in `src/shared/persona.ts`; fresh-line calls in `src/main/claude/persona.ts`.

Roaming (phase 27): `RoamLayer.tsx` is a click-through overlay where the character walks/jumps between panel edges (`shared/roam.ts`), reacts to `watchBus` events and asks buttoned questions (`shared/ask.ts`, throttled by `askGate`).

## Desktop clips
Body clips (see `CLIP_SPECS`): `perch` / `perch_music` (seated, legs dangling; the hip is at `PERCH_SEAT_FRAC` of the cell, the anchor is the feet line as for every clip), `dangle`, `tossed` (whole-body spin + glitch), `land` (squash), `laydown` (once) / `laydown_sleep` (loop), `dance`, and the wired `arrive` / `leave`. Each character's strips carry their own art for the clips they have; the rest borrow idle. In the pet window main forces the pose (`pet:pose`). The HUD uses only the media ones: while something plays (`pet:media`), `presentMedia` turns a resting pose into `dance` / `perch_music` (floating notes) or `watch` / `perch_watch` (idle / perch clip, a holographic screen the eyes follow); effects are in `effects.ts`.

## Moods (phase 64)
`happy`, `worried`, `sad` and `think` have two variants each in `src/shared/mood.ts` (tested), alternating on every repeat. `moodFrame` gives the face and head offsets (Live2D), a small whole-body motion (Live2D and drawn clips without art; packed strips play their own frames) and the effect shapes (`effects.ts`). Calm mode keeps only a weaker face.

## Signature effects (phase 65)

Shard: crystals around the shoulders. Volt: electric arcs on the ribbons and coat seams. Nyx: a glow around the halo.
`src/shared/signature.ts` (tested) holds the strength per mood, the event boost and the shapes; `signaturePaint.ts`
draws them after the figure, anchored on it and inside its body motion. The hit-tests read the figure alone, so effects
never take clicks. Off switch on the Mascot page; calm mode shows a still picture.

## Bond, head pats and mischief (phase 72)

`src/shared/bond.ts` (tested): points, levels, decay, the head-stroke detector and the pat effects; `bondStore.ts` saves
one entry per character. A press that starts on the head (HUD canvas, roaming mascot, desktop pet) strokes it and is not
a click; leaving the head turns it into a drag. Mischief: rules in `src/shared/mischief.ts` (tested), pranks in
`main/windows/mischief.ts`. `HUB_MISCHIEF_S` (unpackaged only) sets a short gap for testing.
