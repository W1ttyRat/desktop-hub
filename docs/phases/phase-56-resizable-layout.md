# Phase 56: Resizable and rearrangeable shell

Goal: the user sets the size, place and visibility of the fixed parts of the HUD. Follows the phase 55 rules.
Today: only the dashboard and project page use `PanelGrid`, and the chat composer is resizable.

## Fixed areas (what each gets)
| Area | Resize | Move | Collapse / hide |
|---|---|---|---|
| Home nav rail | no (icons) | left / right; sections reorder | sections hide (not Appearance, Settings); rail stays |
| Home side panel (mascot, attention) | width | left / right | collapse |
| Home columns | set by the side panel width; stacked under 1180 px | | |
| Home header band | no | no | hide |
| Terminal command list | width | left / right | collapse |
| Terminal, session lists, git diff, tool output, permission details | height | no | no |
| Prompt box | rows (grip, now also keys and double-click) | no | no |
| Session switcher popover | width, list height | no | already opens and closes |
| Tasks drawer | width | left / right | already opens and closes |
| Command palette, project picker | width | no (centred) | already open and close |
| Session tabs | no | already drag and Alt+Left/Right | no |
| Dashboard and project panels | `PanelGrid` (unchanged) | | |

Left as they are: title bar; slash-command suggestions and a card's resume list (short pop-ups); git notice; notes and
commit message boxes (already resizable by their corner).

## Tasks
- [x] List every fixed area first (nav rail, session list, session switcher, Home columns and aside, Home band,
  terminal list, drawers, dialogs, tabs) and note in this file what each gets: resize, move, collapse or hide
- [x] One shared splitter component: drag, arrow keys, double-click resets
- [x] Side areas: adjustable width, collapsible, left or right where it makes sense
- [x] Home nav: reorder and hide sections (settings and Appearance can never be hidden)
- [x] Drawers and tall fixed boxes: adjustable size; session tabs: reorder by dragging if not already possible
- [x] "Reset layout" for everything

## Files
`src/renderer/src/hud/` (`HudHome.tsx`, `HomeNav.tsx`, `HomeAside.tsx`, `SessionList.tsx`, `TerminalPane.tsx`,
`hud.css`), `src/shared/layout.ts` (+ test), layout store in `src/main/`

## Done check
- [x] Every item on the list works by mouse and keyboard, at the minimum window size too; survives a restart
- [x] typecheck and tests green; docs updated
