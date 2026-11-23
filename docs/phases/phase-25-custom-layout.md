# Phase 25 — Customizable layout

**Goal:** the user arranges the HUD: drag, resize, hide and restore panels and widgets.

## Tasks
- Pick a layout approach, record in DECISIONS (e.g. a grid-layout library vs. own snap grid)
- Panels/widgets (mascot, notes, todo, tasks, briefing, usage, terminal, ...) can be moved, resized, hidden and re-added
- "Edit layout" mode toggle so normal clicks don't move things by accident; snap to grid; minimum sizes
- Layout saved per page (Home, project page), "reset to default" button
- Optional: pop a panel out into its own window

## Files touched
`src/renderer/src/hud/` (layout shell, panels), `src/main/store/`, `src/shared/`

## Done check
- [x] (code + tests; live by hand open) Every panel can be moved, resized, hidden and restored; layout survives a restart
- [x] Reset brings back the default layout
- [x] Layout adapts (one-column stack under 760 px) sensibly when the window is resized small
- [x] (live check open) Vitest for the layout model (clamp, collisions, migration of saved layouts); typecheck; live check
