# Phase 8 — Desktop pet mode

**Goal:** mascot lives on the desktop while the HUD is minimized.

## Tasks
- `windows/pet.ts`: transparent, frameless, alwaysOnTop, skipTaskbar; click-through outside the mascot hit area
- Show on minimize; click to restore HUD; drag; position remembered; moved back on-screen if not visible
- Mascot inputs mirrored to the pet over IPC

## Files touched
`src/main/windows/pet.ts`, `src/main/index.ts`, `src/renderer/pet.html` + entry, `src/main/store/*`

## Done check
- [ ] Minimize/restore loop (by hand; code done)
- [ ] Multiple monitors with different DPI scaling, including hit-testing near edges
- [ ] Unplugging a monitor brings the pet back
- [ ] Tray "Show" always restores the HUD
