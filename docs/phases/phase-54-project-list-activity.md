# Phase 54: Project list sorting and filters by activity

Goal: projects that are used show first, inactive ones later, with controls to change that.
Today: `toProjects` (`src/main/projects/scanner.ts`) sorts pinned first, then by name. Cards load activity lazily
(`useCardInfo.ts`), too late for sorting.

## Design
- Activity = latest of: hub session `lastUsed`, last git commit time. "Used more" = number of sessions and commits in
  the last 30 days. Computed in the main process, cached, and added to `Project` (typed in `src/shared/`). Reuse the
  stats and git readers; the first list must not wait for git (send activity as an update).
- Sort modes: Recent activity (default), Most used, Name, Manual (drag and drop, saved).
- Order: pinned, active, then an "Inactive" group, collapsed by default. Inactive = no activity for N days
  (default 30, user can change it).
- Filter chips: All / Active / Inactive, has uncommitted changes, source (Documents / added by hand), hidden.
  Search still finds projects in collapsed groups.
- Sort, filter, N and group collapse state are saved. Cards must not jump while the user is pointing at the list.

## Tasks
- [x] Pure, tested activity, sort and group functions in `src/shared/`
- [x] Main: activity collection and cache, IPC update; project store gets the saved settings and manual order
- [x] UI: sort menu, filter chips, inactive group, inactive threshold setting
- [x] Use the same order in the project picker and the other project lists, where it makes sense

## Files
`src/main/projects/`, `src/main/store/projects.ts`, `src/shared/ipc.ts`, `src/renderer/src/hud/ProjectGrid.tsx`,
`ProjectGridFilter.ts`, `ProjectPicker.tsx`

## Done check
- [x] With real projects: order matches actual use, inactive ones are last, settings survive a restart
- [x] typecheck and tests green; docs updated
