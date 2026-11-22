# Phase 15 — Background tasks and alerts (details to be agreed before starting)

**Goal:** several sessions and scripts can work at the same time; the hub shows what is running or waiting and tells you when something needs you or finishes, even when the HUD is in the background.

## Tasks
- Aggregate per-session/script status (running, waiting for permission, done, failed) in main; show on project cards, tabs and the tray icon
- Windows toast notifications (Electron `Notification`) on: permission needed, task finished, task failed; click focuses the right tab
- Mascot reacts through the director (extends phase 6a/6d with a cross-project summary)
- Settings: which events notify, quiet hours

## Files touched
`src/main/claude/sessionManager.ts` (status aggregation), `src/main/tray.ts`, `src/renderer/src/mascot/director.ts`, `src/shared/ipc.ts`

## Done check
- [ ] Two sessions run in parallel and each state change is visible without opening the tab
- [ ] A toast appears when a background session needs permission
