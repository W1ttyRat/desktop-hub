# Phase 14 — Command palette and global quick prompt

**Goal:** keyboard-first control of the hub.

## Tasks
- Command palette (Ctrl+K in the HUD): jump to project, open session, switch theme, toggle mascot reaction groups, run a saved script
- Global hotkey (Electron `globalShortcut`, configurable) that opens a small quick-prompt box from anywhere: pick a project, type a task, it starts or continues a session there
- Hotkey conflict handling and a setting to disable it

## Files touched
`src/main/` (shortcut registration, quick-prompt window), `src/renderer/src/hud/` (palette), `src/shared/ipc.ts`

## Done check
- [x] Palette reaches every project and the main actions
- [x] Global hotkey registers (Ctrl+Alt+H) and the quick window sends a prompt to the chosen project (new or continued session). Open: press the hotkey by hand with another app focused (synthetic OS key injection was blocked here)
