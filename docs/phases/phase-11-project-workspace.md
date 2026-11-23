# Phase 11 — Project workspace page

**Goal:** opening a project opens its own subpage (workspace) instead of jumping straight into a chat tab; it is the home for everything per-project.

## Tasks
- Project page route: header + dashboard (git branch, uncommitted changes, last Claude session, "resume" / "new session")
- Sub-sections laid out as panels or sub-tabs: Sessions, Notes/Todo (phase 12), Terminal/Scripts (phase 13)
- Sessions list per project (history from the SDK session store) with resume
- Git info read-only in main (no writes to the project)

## Files touched
`src/renderer/src/hud/` (new `ProjectPage*`, `Tabs.tsx`), `src/main/projects/` (git info), `src/shared/ipc.ts`

## Done check
- [x] Clicking a project card opens its page; sessions still open from it
- [x] Dashboard shows branch, dirty state, last session
