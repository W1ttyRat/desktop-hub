# mascot

Original holographic mascot "Wisp" (droplet spirit, visor eyes, two orbs). Code-drawn; no assets.

- `src/shared/mascot.ts` — input types (Rive-compatible: state, emotion, isTalking, lookX/lookY, blink/poke counters,
  visemeIndex) and the pure `reduceMascot` reducer (tested).
- `MascotController.ts` — holds inputs, `dispatch(action)`, `subscribe`; `useMascotInputs` hook. Later phases feed it
  from the session bus; a future `RiveMascot` reads the same inputs.
- `CanvasMascot.tsx` — rAF canvas renderer (`drawWisp`), mouse look + click poke, reads colors from theme tokens.
- `HologramLayer.ts` — particles, scanlines, scan sweep, projector rings.
- `MascotDebugPanel.tsx` — buttons for every state/emotion/trigger (on the HUD home screen).

Triggers (`blink`, `poke`) are counters: a renderer plays the animation whenever the number changes.
While `isTalking`, `useFakeVisemes` randomises the mouth until real audio drives `visemeIndex` (phase 10).

Persona bubble (phase 7): `director.speak` → `PersonaSpeaker` (`speaker.ts`: rate limit, bank line, optional fresh line via
`window.hub.persona.freshLine`) → `SpeechBubble.tsx`. Lines/limiter live in `src/shared/persona.ts`; fresh-line calls in `src/main/claude/persona.ts`.
