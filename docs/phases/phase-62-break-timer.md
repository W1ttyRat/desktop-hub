# Phase 62: Break timer

Goal: a break reminder leads to a visible countdown of the break.

## Tasks
- [ ] The reminder offers "Start break" and snooze; the countdown does not start by itself
- [ ] Countdown with time left and cancel, and a mascot announcement when it ends; usable both in the app and when only
      the desktop pet is visible
- [ ] Settings in minutes: break length (default 5) and work time before a reminder (replaces normal / often, keeps
      off; migrate the saved value)
- [ ] "Remind me now" runs the whole flow for testing

## Files
`src/shared/breaks.ts`, `src/renderer/src/mascot/director.ts`, `useMascotHost.ts`, `SpeechBubble.tsx`,
`MascotDebugPanel.tsx`, `src/renderer/src/pet.tsx`, `src/main/windows/pet.ts`, `src/shared/ipc.ts`

## Done check
- [ ] With a 1 minute break: start, cancel and finish work with the HUD open and minimized
- [ ] typecheck and tests green; docs updated
