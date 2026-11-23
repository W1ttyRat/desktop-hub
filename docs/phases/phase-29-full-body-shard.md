# Phase 29 — Full-body Shard

**Goal:** the mascot is a whole character (head to boots), not a bust. (Source: user notes, 2026-11-23. Builds on
phases 5, 9, 24, 27 and `docs/mascot-style.md`.)

## Tasks
- **Update the style brief first** (`docs/mascot-style.md`): drop "bust framing"; add full-body proportions
  (about 5–6 heads tall, stylized), legs/boots, arms/hands, long coat or jacket tails as shard polygons, a waist/hip
  shard line. Same shape language, two-tone flat shards, theme tokens only, no new hardcoded colors.
- **Renderer:** extend `drawShardGirl.ts` with separate parts: head, torso, two arms, two legs. Each part is its own
  transform (so poses can move limbs). Face must stay readable: head is drawn larger than realistic (chibi-leaning) so
  it reads at the small size.
- **Pose rig (simple):** a 2D skeleton with a few joints (hip, shoulders, elbows, knees) driven by per-pose keyframes.
  Rework the 9 phase-27 poses (walk, run, sit, sleep, wave, think, surprised, stretch, idle) as limb animations
  instead of whole-body transforms. Feet stay anchored for `facing` mirroring.
- **Framing:** canvas aspect changes from bust to tall. Update the HUD mascot panel, `RoamLayer` collision size
  (feet = perch point), and the pet window size/hit-test (`petHit.ts`) for the taller silhouette. Keep default sizes
  small enough not to cover content; add a size setting (small / medium / large).
- **Rive path:** unchanged (bust Wisp stays as the alternate renderer); note the mismatch in DECISIONS.
- Keep the glitch effect (`glitch.ts`, `glitchPaint.ts`) working on the full silhouette.

## Files touched
`src/renderer/src/mascot/` (`drawShardGirl.ts`, new `rig.ts` + poses, `CanvasMascot.tsx`, `RoamLayer.tsx`, `petHit.ts`),
`src/main/windows/` (pet size), `docs/mascot-style.md`, `docs/ARCHITECTURE.md`

## Done check
- [ ] Full body visible in the HUD panel, roaming layer and pet window; face still readable
- [ ] All poses animate limbs; expressions and visemes still work
- [ ] Perching/feet alignment correct on panel edges; pet hit-test matches the new silhouette
- [ ] Size setting works; Vitest for rig interpolation + hit-test; typecheck; CPU not worse than phase 27
