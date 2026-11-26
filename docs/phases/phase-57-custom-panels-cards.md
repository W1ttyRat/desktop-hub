# Phase 57: Customizable panels and project cards

Goal: the content pages are as editable as the dashboard. Needs phase 54; follows the phase 55 rules.

## Tasks
- [x] Projects home uses `PanelGrid` (project list, band, aside panels), so they can be moved, resized and hidden;
  this replaces the fixed two-column grid
- [x] Any dashboard panel can be added to the projects home and the other way round
- [x] Project cards: grid or compact list view, card size, which fields show (branch, changes, activity, idle days,
  buttons), in what order
- [x] `PanelGrid` polish: finer snap if 12 columns / 40 px rows feel coarse (migrate saved layouts), edit mode easy
  to find, reset per page
- [x] Named layout presets (save, switch, delete)

## Files
`src/renderer/src/hud/PanelGrid.tsx`, `HudHome.tsx`, `ProjectGrid.tsx`, `ProjectGridCard.tsx`, `ProjectPage.tsx`,
`src/shared/layout.ts` (+ test)

## Done check
- [x] Old saved layouts load unchanged; moved panels, card view and presets survive a restart
- [x] typecheck and tests green; docs updated
