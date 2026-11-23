# mascot

Original holographic mascot "Shard": a soft-anime netrunner girl, drawn once by `art/drawShard.ts` and baked into sprite strips (`npm run bake:mascot`, style brief in `docs/mascot-style.md`). The player (`spritePlayer.ts`) plays the strips; nothing is drawn live except the hologram layer and the glitch/zap effects.

**Characters:** `characters.ts` picks Shard (sprites, default) or the AI-drawn pictures Volt / Nyx (Gemini stills in `art/`, cut by `npm run pack:ai -- --figures`, animated by `drawPicture.ts` transforms). `artStyle.ts` picks Smooth or Pixel for Shard. `pictureLayout.ts` (tested) places pictures and hit-tests their alpha.

**Adding a clip:** add a `ClipSpec` to `CLIP_SPECS` in `src/shared/sprites.ts` (frames, fps, loop, pose, expression, overlays), give `bodyPose` in `scripts/bake-mascot.ts` anything special, map it in `clipFor` if states should pick it, run `npm run bake:mascot`, check `npm run sheet:mascot -- <out.png>`, commit the strips.

- `src/shared/mascot.ts` — input types (Rive-compatible: state, emotion, isTalking, lookX/lookY, blink/poke counters,
  visemeIndex) and the pure `reduceMascot` reducer (tested).
- `MascotController.ts` — holds inputs, `dispatch(action)`, `subscribe`; `useMascotInputs` hook. Later phases feed it
  from the session bus; a future `RiveMascot` reads the same inputs.
- `SpriteMascot.tsx` — rAF canvas renderer (sprite player or picture), mouse look + click poke, reads colors from theme tokens.
- `glitch.ts` (pure, tested) + `glitchPaint.ts` — RGB-split + sliced-band glitch on poke, mood change and rare idle bursts; offscreen buffers only while active.
- `HologramLayer.ts` — particles, scanlines, scan sweep, projector rings.
- `MascotDebugPanel.tsx` — buttons for every state/emotion/trigger (on the HUD home screen).

Triggers (`blink`, `poke`) are counters: a renderer plays the animation whenever the number changes.
While `isTalking` with no real audio, `useFakeVisemes` randomises the mouth (debug panel). Phase 10: spoken replies set `controller.externalVisemes`; `useVoiceReplies` (hud/) dispatches `visemeIndex` from SAPI visemes and `director.setSpeaking` holds the `talking` state.

Persona bubble (phase 7): `director.speak` → `PersonaSpeaker` (`speaker.ts`: rate limit, bank line, optional fresh line via
`window.hub.persona.freshLine`) → `SpeechBubble.tsx`. Lines/limiter live in `src/shared/persona.ts`; fresh-line calls in `src/main/claude/persona.ts`.

Roaming (phase 27): `RoamLayer.tsx` is a click-through overlay where the character walks/jumps between panel edges (`shared/roam.ts`), reacts to `watchBus` events and asks buttoned questions (`shared/ask.ts`, throttled by `askGate`). Poses are `shared/pose.ts` transforms applied in `CanvasMascot`. Details in docs/DECISIONS.md "Phase 27".

## Phase 34 clips
New body clips (see `CLIP_SPECS`): `perch` / `perch_music` (seated, legs dangling; the hip is at `PERCH_SEAT_FRAC` of the cell, the anchor is the feet line as for every clip), `dangle`, `tossed` (whole-body spin + glitch), `land` (squash), `laydown` (once) / `laydown_sleep` (loop), `dance`, and the wired `arrive` / `leave`. Tumble, lying and squash are whole-body transforms in `scripts/bake-mascot.ts` (`ClipSpec.xform`); each frame's face anchor goes through the same transform, so the blink / mouth overlays still line up. Eyes and mouth overlays are shared by all body clips (no per-clip blink or talk art). In the pet window main forces the pose (`pet:pose`); in the HUD these poses are never used.
