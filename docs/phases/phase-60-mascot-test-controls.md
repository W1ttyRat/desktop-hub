# Phase 60: Mascot page test controls and wording

Goal: every animation can be triggered by hand, and the Mascot page uses words a user understands.

## Tasks
- [x] "Test animations" group with a button per body pose and clip (walk, run, perch, perch with music, dangle, tossed,
      land, lie down, sleep, dance, arrive, leave, wave, think and the rest), plus "back to normal"
- [x] A target choice: panel preview or desktop pet (shown while testing, even with the HUD open). The forced pose goes
      through a typed IPC channel, changes no saved setting and cannot leave the pet stuck
- [x] Replace the `6a` to `6d` labels (internal phase numbers: Claude activity, interactions, idle life, system events)
      with plain names and short help text; clean up other unclear labels
- [x] Group the controls under headings (the visual design comes in phases 67-68)

## Files
`src/renderer/src/mascot/MascotDebugPanel.tsx`, `MascotController.ts`, `pet.tsx`, `src/shared/pose.ts`, `sprites.ts`,
`ipc.ts`, `src/preload/index.ts`, `src/main/windows/pet.ts`, `companion.ts`

## Done check
- [x] Every button shows its animation on both targets; "back to normal" and leaving the page restore normal behaviour
- [x] typecheck and tests green; docs updated
