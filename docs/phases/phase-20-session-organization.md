# Phase 20 — Session organization

**Goal:** past and open sessions are easy to find and arrange the way the user wants.

## Tasks
- Search past sessions per project (title + first prompt; text search over the SDK transcript only if cheap)
- Rename and pin sessions; pinned ones stay on top
- Session groups (user-named, collapsible), e.g. "bugfix", "feature X"
- Drag and drop: reorder tabs, reorder sessions in the list, move sessions between groups, reorder groups
  (pick one small DnD library or native HTML5 DnD; record the choice in DECISIONS)
- Order, names, pins and groups persisted per project in the store

## Files touched
`src/renderer/src/hud/` (tabs, session list), `src/main/store/`, `src/shared/`

## Done check
- [x] Search finds a session by title and by first prompt (also by custom name; a word past the 60-char title is found via `firstPrompt`)
- [x] Rename, pin, group, and every drag case survive a restart (session list: verified live after restarting the dev app). Tab order is session-only by design: tabs themselves do not survive a restart (see DECISIONS)
- [x] Keyboard fallback for reorder (accessibility): Alt+arrows on rows/group headers/tabs, focus kept; "Move to group" select
- [x] Vitest for the order/group reducer; typecheck; live check in the dev app
