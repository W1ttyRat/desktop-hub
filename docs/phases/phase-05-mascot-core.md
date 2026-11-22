# Phase 5 — Mascot core (in-HUD)

**Goal:** code-drawn holographic mascot driven by Rive-compatible inputs.

## Tasks
- `MascotController` (inputs: state, emotion, isTalking, lookX/lookY, blink/poke triggers, visemeIndex)
- `CanvasMascot` (original silhouette/colors), `HologramLayer` (particles, scanlines) using theme tokens
- States idle/thinking/talking; debug panel with buttons for every state
- Vitest: mascot state reducer

## Files touched
`src/renderer/src/mascot/*` (+ README), `src/shared/mascot.ts`

## Done check
- [x] Debug panel buttons drive every state (verified in a browser harness; not yet seen in the packaged Electron window)
