# Phase 12 — Notes and todo (per project)

**Goal:** a notes + todo container for each project, shown on its workspace page (phase 11).

## Tasks
- Storage in the hub's own userData (keyed by project path), never inside the project's repo or `.claude/`; optional "export to project" later
- Todo list (add, tick, reorder, delete) and free-text/Markdown notes, autosaved
- A small global scratch list on the Home screen for non-project items
- Optional: "Ask Claude to work on this todo" opens a session with the item as the first prompt

## Files touched
`src/main/store/`, `src/shared/ipc.ts`, `src/renderer/src/hud/` (notes/todo panels)

## Done check
- [ ] Notes and todos persist per project across restarts
- [ ] Nothing is written into other repos
