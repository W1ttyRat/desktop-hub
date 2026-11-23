# Phase 15 — Background tasks and alerts (details agreed with the user, built)

**Goal:** several sessions and scripts can work at the same time; the hub shows what is running or waiting and tells you when something needs you or finishes, even when the HUD is in the background.

## Tasks
- Aggregate per-session/script status (running, waiting for permission, done, failed) in main; show on project cards, tabs and the tray icon
- Windows toast notifications (Electron `Notification`) on: permission needed, task finished, task failed; click focuses the right tab
- Background tasks container (like Claude's own background-tasks list), always reachable from the HUD: one row per running session/script with project name, state and a few words on what it is doing right now (latest tool call or text, for example "Editing src/app.ts", "Running npm test", "Waiting: allow Bash?"); click a row to jump to its tab, buttons to stop or answer a permission inline
- Mascot reacts through the director (extends phase 6a/6d with a cross-project summary)
- Settings: which events notify, quiet hours

## Files touched
`src/main/claude/sessionManager.ts` (status aggregation), `src/main/tray.ts`, `src/renderer/src/mascot/director.ts`, `src/shared/ipc.ts`

## Done check
- [x] Two sessions run in parallel and each state change is visible without opening the tab
- [x] The background tasks container lists every running task with a live one-line summary
- [x] A toast appears when a background session needs permission (seen in the main-process toast log; HUD minimized)
