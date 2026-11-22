# Phase 9 — Rive swap (later)

**Goal:** replace CanvasMascot with a Rive character on the same inputs.

## Tasks
- Choose an AI text-to-SVG generator; produce original art
- Configure Rive Editor MCP in project `.mcp.json` (never global); rig + state machine
- `RiveMascot` with `@rive-app/react-canvas` on the `MascotController` inputs; HologramLayer stays on top

## Files touched
`.mcp.json`, `src/renderer/src/mascot/RiveMascot*`, `resources/mascot.riv`

## Done check
- [x] (verified in a browser harness against mascot.riv; not yet in Electron) Debug panel drives every state on the Rive renderer
