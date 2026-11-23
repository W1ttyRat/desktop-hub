# Phase 24 — Livelier desktop pet

**Goal:** when the HUD is minimized and the mascot sits in the corner, it still follows the cursor with its eyes
and reacts to what the user does, without spamming.

## Tasks
- Eye tracking in pet mode: main polls `screen.getCursorScreenPoint()` (~15–30 Hz, only while the pet is visible),
  sends the position relative to the pet window; mascot maps it to gaze (DPI-aware, works across monitors)
- Reactions to user activity (each with a toggle): cursor comes close / hovers, click on the pet, long idle → sleepy,
  return after idle → wake up, session or script events (from TaskTracker), app focus switches if cheap
- Central cooldown in `MascotDirector`: global minimum gap, per-reaction cooldown, priority (important events
  can skip the queue), "calm / normal / lively" setting
- No input logging: only positions/events in memory

## Files touched
`src/main/windows/` (pet, cursor poll), `src/renderer/src/mascot/` (director, gaze), `src/shared/`

## Done check
- [~] (code only, not seen live) Eyes follow the cursor in pet mode on both monitors; no polling when the pet is hidden
- [x] Each reaction fires; rapid triggers are throttled by the cooldown (Vitest)
- [~] (not measured) CPU stays low with the pet idle (check Task Manager)
- [x] Vitest for the cooldown/priority logic and gaze mapping; typecheck (by-hand look in the real app still open)
