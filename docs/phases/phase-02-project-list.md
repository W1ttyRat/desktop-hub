# Phase 2 — Project list

**Goal:** HUD shows every project folder as a card.

## Tasks
- `src/main/projects/scanner.ts`: top-level folders of `~/Documents` (not `app.getPath('documents')`, see DECISIONS) + manual list; chokidar `depth: 0`
- Add/remove manual folders (folder picker), hide/pin, search
- HUD project grid + cards with "Open Claude session" action (wired in phase 3)
- Vitest: scanner (never descends into `node_modules`, handles missing manual folders)

## Files touched
`src/main/projects/*`, `src/main/store/*`, `src/shared/ipc.ts`, `src/preload/index.ts`, `src/renderer/src/hud/ProjectGrid*`

## Done check
- [x] All Documents folders appear without crawling node_modules — packaged-build run: 68 Documents cards
  (72 entries in `~/Documents` minus `.github` + 3 legacy junctions), 0 `node_modules` paths; the scanner listed only
  the root (+ failed junction probes). Root is `~/Documents` only, see DECISIONS.
- [x] A manual folder persists after restart — verified over DevTools protocol on the built app: manual folders in
  `projects.json` load as cards (existing one normal, deleted one flagged "missing"), a pin set through `window.hub`
  survived a full restart. Not yet done: clicking "+ Add folder" through the native picker by hand.
- [x] typecheck + tests pass (14 tests)
