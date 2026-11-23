# Phase 16 — React to PC notifications (later)

**Goal:** the mascot reacts to notifications the PC receives (for example a new Outlook mail).

## Tasks
- Research first, record in DECISIONS: Windows `UserNotificationListener` (native module, needs the user's Windows permission) vs. polling Outlook through Microsoft Graph vs. unread-count/taskbar badge
- Pick the least invasive option that works; send events through `director.onSystem({ type: 'notification' })` (already exists from phase 6d)
- Per-source enable switches; no notification content stored or sent anywhere

## Files touched
`src/main/` (notification source), `src/renderer/src/mascot/director.ts`, `src/shared/ipc.ts`

## Done check
- [ ] A real new Outlook mail makes the mascot react (open: pipeline verified with a synthetic toast from another app; try a real mail by hand with the switch on)
