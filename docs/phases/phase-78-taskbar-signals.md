# Phase 78: Taskbar signals

Goal: notice a waiting or finished session without opening the hub.

## Tasks
- [ ] Taskbar overlay icon with the same colours as the tray badge (`src/main/tasks/badge.ts`)
- [ ] Flash the taskbar button when a session waits for permission or finishes while the hub is not focused; stop on
      focus. Setting to turn flashing off
- [ ] Taskbar progress bar while sessions run (indeterminate)

## Files
`src/main/tasks/badge.ts`, `tasksIpc.ts`, `src/main/windows/hud.ts`, `src/main/store/settings.ts`,
`src/renderer/src/hud/NotifySettingsPanel.tsx`

## Done check
- [ ] Waiting, failed, running and quiet states show correctly with the hub minimized
- [ ] typecheck and tests green; docs updated
