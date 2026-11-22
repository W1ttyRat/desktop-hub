# Phase 2 — Project list

**Goal:** HUD shows every project folder as a card.

## Tasks
- `src/main/projects/scanner.ts`: top-level folders of `app.getPath('documents')` + manual list; chokidar `depth: 0`
- Add/remove manual folders (folder picker), hide/pin, search
- HUD project grid + cards with "Open Claude session" action (wired in phase 3)
- Vitest: scanner (never descends into `node_modules`, handles missing manual folders)

## Files touched
`src/main/projects/*`, `src/main/store/*`, `src/shared/ipc.ts`, `src/preload/index.ts`, `src/renderer/src/hud/ProjectGrid*`

## Done check
- [ ] All Documents folders appear without crawling node_modules
- [ ] A manual folder persists after restart
- [ ] typecheck + tests pass
