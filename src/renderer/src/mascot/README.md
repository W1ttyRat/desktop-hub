# mascot

Original holographic mascot: an anime/manga-styled girl (`drawAnimeGirl.ts`; the Rive file still holds the older "Wisp" art). Code-drawn; no assets.

- `src/shared/mascot.ts` — input types (Rive-compatible: state, emotion, isTalking, lookX/lookY, blink/poke counters,
  visemeIndex) and the pure `reduceMascot` reducer (tested).
- `MascotController.ts` — holds inputs, `dispatch(action)`, `subscribe`; `useMascotInputs` hook. Later phases feed it
  from the session bus; a future `RiveMascot` reads the same inputs.
- `CanvasMascot.tsx` — rAF canvas renderer (`drawAnimeGirl`), mouse look + click poke, reads colors from theme tokens.
- `HologramLayer.ts` — particles, scanlines, scan sweep, projector rings.
- `MascotDebugPanel.tsx` — buttons for every state/emotion/trigger (on the HUD home screen).

Triggers (`blink`, `poke`) are counters: a renderer plays the animation whenever the number changes.
While `isTalking` with no real audio, `useFakeVisemes` randomises the mouth (debug panel). Phase 10: spoken replies set `controller.externalVisemes`; `useVoiceReplies` (hud/) dispatches `visemeIndex` from SAPI visemes and `director.setSpeaking` holds the `talking` state.

Persona bubble (phase 7): `director.speak` → `PersonaSpeaker` (`speaker.ts`: rate limit, bank line, optional fresh line via
`window.hub.persona.freshLine`) → `SpeechBubble.tsx`. Lines/limiter live in `src/shared/persona.ts`; fresh-line calls in `src/main/claude/persona.ts`.

Rive (phase 9): `Mascot.tsx` picks `CanvasMascot` or `RiveMascot` (`riveAsset.ts` holds the asset glob, wasm URL and input names).
`RiveMascot` needs `resources/mascot.riv` with state machine `Wisp` and a bound view model with properties `state`, `emotion` (numbers = index in
`MASCOT_STATES`/`MASCOT_EMOTIONS`), `isTalking` (bool), `lookX`, `lookY`, `visemeIndex` (numbers), `blink`, `poke` (triggers).
Without the file it falls back to the canvas renderer.
