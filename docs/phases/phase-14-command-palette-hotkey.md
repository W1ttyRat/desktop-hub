# Phase 14 — Command palette and global quick prompt

**Goal:** keyboard-first control of the hub.

## Tasks
- Command palette (Ctrl+K in the HUD): jump to project, open session, switch theme, toggle mascot reaction groups, run a saved script
- Global hotkey (Electron `globalShortcut`, configurable) that opens a small quick-prompt box from anywhere: pick a project, type a task, it starts or continues a session there
- Hotkey conflict handling and a setting to disable it

## Files touched
`src/main/` (shortcut registration, quick-prompt window), `src/renderer/src/hud/` (palette), `src/shared/ipc.ts`

## Done check
- [ ] Palette reaches every project and the main actions
- [ ] Global hotkey works while another app is focused and sends a prompt to the chosen project
