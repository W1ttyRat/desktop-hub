# Phase 30 — Zap / glitch-teleport movement

**Goal:** when the mascot moves it does not walk smoothly. It zaps: flickers out, glitches, and reappears somewhere
else, like a netrunner hopping through the net. (Source: user notes, 2026-11-23. Builds on phases 24, 27, 29.
Supersedes the phase-27 rule "non-teleporting walker/jumps" for the default style.)

## Tasks
- **Zap move:** replace walk/jump travel with a three-beat teleport: (1) wind-up glitch at the start point (RGB split,
  sliced offsets, brief shrink to a line), (2) short blank/static gap (60–150 ms), (3) materialize at the target with a
  scanline reveal and a small shock ring. Short "stutter hops" (2–3 quick micro-teleports along the way) for longer
  distances.
- **Reuse the glitch engine:** extend `glitch.ts` / `glitchPaint.ts` with `zapOut` / `zapIn` effects; they must cost
  nothing when inactive. Optional faint afterimage trail at the old position, fading in about 300 ms.
- **Behavior system:** `roam` planner picks targets as before but travels by zap; vary the pattern (single zap,
  stutter chain, zap-then-settle on a perch). Keep a movement-style setting: **zap** (default) / **smooth** (old
  walking) so the old behavior stays available.
- **Pet mode:** the same zap between desktop positions; on minimize the mascot zaps out of the HUD and into the pet
  window (and back on restore). Clamp targets to monitor work areas as `clampPetPosition` does.
- **Click-through safety:** during a zap the hit area follows the visible position only; no invisible click blocker at
  the old spot.
- **Reduced motion:** respect a "calm" setting (fewer, shorter flashes; no strobing: cap flash rate, nothing faster
  than about 3 flashes per second). Frame cap and pause-when-hidden stay.
- Optional sound hook left out (no audio in this phase).

## Files touched
`src/renderer/src/mascot/` (`glitch.ts`, `glitchPaint.ts`, `RoamLayer.tsx`, roam planner, `roamSettings.ts`),
`src/main/windows/` (pet handoff), `src/shared/` (movement-style setting), `docs/mascot-style.md` (Motion section)

## Done check
- [x] (code + tests; not seen live) Moving between panels shows wind-up, gap, reveal; never slides
- [x] (code + tests; not seen live) Smooth/zap setting works and persists; calm mode limits flashing
- [x] (code + tests; not seen live) No click blocking at the old or new position; pet handoff: pet zaps in on minimize, HUD zaps in on restore (no zap-out before minimize, see DECISIONS)
- [x] Vitest for zap sequencing (phase timings, target clamp, rate cap); typecheck. CPU idle/roaming NOT measured (needs Task Manager by hand)
