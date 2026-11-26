# Phase 56: Resizable and rearrangeable shell

Goal: the user sets the size, place and visibility of the fixed parts of the HUD. Follows the phase 55 rules.
Today: only the dashboard and project page use `PanelGrid`, and the chat composer is resizable.

## Tasks
- [ ] List every fixed area first (nav rail, session list, session switcher, Home columns and aside, Home band,
  terminal list, drawers, dialogs, tabs) and note in this file what each gets: resize, move, collapse or hide
- [ ] One shared splitter component: drag, arrow keys, double-click resets
- [ ] Side areas: adjustable width, collapsible, left or right where it makes sense
- [ ] Home nav: reorder and hide sections (settings and Appearance can never be hidden)
- [ ] Drawers and tall fixed boxes: adjustable size; session tabs: reorder by dragging if not already possible
- [ ] "Reset layout" for everything

## Files
`src/renderer/src/hud/` (`HudHome.tsx`, `HomeNav.tsx`, `HomeAside.tsx`, `SessionList.tsx`, `TerminalPane.tsx`,
`hud.css`), `src/shared/layout.ts` (+ test), layout store in `src/main/`

## Done check
- [ ] Every item on the list works by mouse and keyboard, at the minimum window size too; survives a restart
- [ ] typecheck and tests green; docs updated
