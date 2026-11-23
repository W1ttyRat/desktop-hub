# Phase 32 — Slim Shard

**Goal:** Shard reads as a slim, appealing figure instead of bulky armor, at 150–300 px on the transparent pet window.
(Source: mascot redesign research, 2026-11-23. Owner verdict: "too bulky, blocky and looks weird". Direction A+:
keep the procedural canvas, slim and taper the body, enlarge the head ~25%. Builds on phases 27, 29, 30.)

## Diagnosis (from `drawShardGirl.ts`)
- Pauldrons span ±1.7u and the hair crest reaches 2.6u, far wider than the 1.77u torso.
- Torso is an 8-point slab with no taper (1.77u shoulders, 1.16u waist, `BONES.torso` 2.3) and a thin bolted-on neck.
- `segment()` limbs are thick straight quads (thigh 0.6u wide, 3:1); boots and knee diamonds read as plating.
- One edge weight (`max(1, u*0.035)`, ~1 px) and no consistent light direction; no curves at all.
- About 4.5 heads tall: neither chibi nor slim, so the face is small at pet size.

## Tasks
1. **Proportion constants:** move the new u-based sizes into `src/shared/rig.ts` (`BONES`, `HIP_X`, `SHOULDER`) and a
   small shared `SHARD_DIMS` object so the drawer, `petHit.ts` and tests read the same numbers.
   Target spec (u = head width): head about 1.0u wide, ~3.5 heads tall; torso shoulders 1.0u, waist 0.6u, length 1.3u;
   upper arm 0.18u, forearm 0.12u; thigh 0.26u tapering to 0.15u, shin to 0.10u; boots 0.28u wide; pauldrons ≤1.3u
   total; hair ≤2.0u wide.
2. **Slim the parts:** shrink pauldrons and hair crest width (~25%), narrow limbs, shrink boots and sole wedge, taper and
   shorten the torso, drop the knee diamonds and extra chest panels.
3. **Head:** enlarge ~25%, slim the neck and collar, keep eyes/brows/mouth anchored to the new face size.
4. **Curves:** give `poly`/`segment`/`face` an optional curved edge (`quadraticCurveTo`) for limb ends and outer
   contours; keep angular hair, eyes and glitch shards so the shard theme survives (shape contrast).
5. **Line and light:** outer outline ~0.05u, inner lines ~0.025u; one light rule (key upper left, shade lower right,
   rim glow in `c.glow` on the right edge) applied by `shard`/`slab`/`segment`.
6. **Rig and hit-test:** re-check `solveLegs`/`hipHeight`/`GROUND`, `MASCOT_ASPECT` and the canvas width (figure is now
   narrower), `petHit.ts` silhouette and the roam/zap feet position.
7. **Docs:** update `docs/mascot-style.md` (curves now allowed, new ratios, light direction) and log the decision in
   `docs/DECISIONS.md`.

## Files touched
`src/renderer/src/mascot/drawShardGirl.ts`, `src/shared/rig.ts` (+ test), `src/main/windows/` / `petHit.ts` (+ test)
if the hit area changes, `docs/mascot-style.md`, `docs/DECISIONS.md`

## Constraints
Original art only; keep the holographic look and all 3 theme token sets (palette: ink `#0c0a14`, skin `#ece8f7`,
skin shade `#c6c0da`, primary, secondary, plus glow). No new dependencies. Pose rig, size setting, zap/smooth movement
and calm mode must keep working.

## Done check
- [x] Silhouette test: solid black fill still reads as a slim figure with a clear head, torso, arms and legs
- [x] Screenshots at small / medium / large pet size in all 3 themes look slim, not blocky; face readable
- [x] All poses (stand, walk, run, sit, sleep, wave, think, surprised, stretch) still plant the feet on the ground line
- [x] `petHit.ts` hit area follows the new figure; zap travel and roam land correctly
- [x] Vitest (rig dims, hit-test), typecheck, build green
