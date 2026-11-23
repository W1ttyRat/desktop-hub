# Phase 31 — Graphs and statistics

**Goal:** the app shows its own data visually: charts and numbers instead of only lists. (Source: user notes,
2026-11-23. Builds on phases 11, 15, 22, 23, 25.)

## Tasks
- **Chart kit (no heavy dependency):** small SVG components in `src/renderer/src/charts/`: `Sparkline`, `BarChart`,
  `StackedBars`, `LineChart`, `Donut`, `Heatmap` (calendar grid), `StatTile`. Colors from theme tokens (3 themes),
  readable in all; tooltips on hover; axis labels; keyboard-focusable; reduce animation when "calm". Only add a library
  if one of these turns out too costly to hand-write; record it in DECISIONS.
- **Stats model in main (`src/main/stats/`):** pure aggregation functions over data already stored (no new tracking of
  input): usage per day/project/model (`usage.json`), sessions per day and run time, tool/permission counts,
  git commits per day per project (from git log), todos done/open, tasks done/failed (TaskTracker), mascot
  interactions (pokes, praise). Typed IPC in `src/shared/`. Add a light event log (`stats.json`: timestamp + kind +
  project, nothing else) only for things not stored yet; cap its size and let the user clear it.
- **Home "Statistics" page:** period switch (7 / 30 / 90 days), tiles (cost, tokens, sessions, commits, todos done),
  cost-over-time line, usage by project donut, activity heatmap (sessions + commits per day), model split, busiest
  hours bar.
- **Dashboard panels:** add 2–3 compact chart panels to the Home Dashboard grid (phase 25 layout): usage sparkline,
  activity heatmap, tasks summary. They hide/resize like other panels.
- **Project page:** a "Stats" panel per project: commits and sessions per week, cost trend, todo burn-down, most
  changed files (from git).
- **Usage page upgrade:** replace/augment existing bars with the new chart kit; keep CSV export.
- **Mascot link (small):** it can comment on a notable stat (record day, cost spike) through `ReactionGate`.
- Empty states for no data; "what is this" one-liners like phase 26.

## Files touched
`src/renderer/src/charts/` (new), `src/main/stats/` (new), `src/shared/` (stats IPC), `src/renderer/src/hud/`
(Statistics page, panels), existing Usage page and project page, `docs/ARCHITECTURE.md`

## Done check
- [x] Statistics page shows all charts with real data (live, over CDP), period switch works; empty state is code + shared copy, not seen on a fresh profile
- [x] Dashboard + project panels render (live, appended to an existing saved layout); drag/resize/hide use the unchanged phase-25 grid and were not tried by hand
- [x] Charts readable in all 3 themes; hover tooltips + keyboard focus work (focus tooltip seen live)
- [x] Vitest for aggregation (day buckets, time zones, empty input) and chart scale helpers; typecheck; no input logging added
