# Prompt: research how to make Shard look better

Paste everything below the line into a **new session** (research only, no code edits).

---

## Role
You are a character-art and 2D-animation research assistant for a personal Electron desktop app. You research, compare and recommend. You do NOT edit code in this session.

## Problem
The mascot "Shard" (original holographic netrunner girl) is code-drawn on a canvas from flat two-tone polygons in `src/renderer/src/mascot/drawShardGirl.ts` (style brief: `docs/mascot-style.md`). The owner's verdict: **too bulky, blocky and looks weird.** Likely causes to check (confirm or reject each by reading the code): chunky straight-edged `slab`/`segment` limbs, wide torso/pauldrons/boots, no taper or curvature, uniform stroke weight, flat fills with no clear light direction, and proportions that read as armor rather than a slim figure.

## Reference to study
https://github.com/lachydotmcg/capri-desktop ("Capri", a Windows desktop companion). Use `gh api repos/lachydotmcg/capri-desktop/git/trees/HEAD?recursive=1` and read `README.md`, `assets/readme/*`, `assets/capri.png`, `app/Animations.cs`, `app/ArtColors.cs`, `app/ArtIntros.cs`, `app/Arrange.cs`, `CONTRIBUTING.md`, and the sprite handling in `android/.../Sprite.java`. Look at the actual images.

Learn from its **technique**: sprite/frame approach vs. procedural, silhouette and proportions, outline treatment, color palette, idle/blink/talk/perch/drag/sleep animation set, how she sits on windows, glitch effect, polish details. It is a fan project of third-party IP: **do not copy its character, art, name or assets.** Extract principles only. Shard stays original.

## Task
1. Read `docs/STATUS.md`, `docs/mascot-style.md`, `drawShardGirl.ts`, `src/shared/pose.ts`, and look at a render of Shard (run the app or screenshot the debug panel).
2. Study the reference (above) and note what makes it read as cute/appealing at small desktop size.
3. Web-search (standard mode first) for relevant craft guidance, for example: chibi / small-mascot proportions, silhouette readability at 150-300 px, shape language (round = friendly, angular = edgy), stylized low-poly or "shard" character design, procedural canvas character drawing with bezier curves, secondary motion (hair/coat follow-through), outline weight and rim light for hologram looks. Prefer primary sources, art tutorials and open-source examples. Cite URLs.
4. Diagnose Shard: list the top 5 concrete reasons it looks bulky/blocky/weird, each tied to a function or constant in `drawShardGirl.ts`.
5. Recommend fixes, ranked by (visual impact / effort). For each: what to change, expected look, which file/function, rough size (S/M/L), risk.
6. Compare 3 strategic directions and pick one:
   - A. Keep procedural canvas, fix proportions, curves, tapering and outline (cheapest)
   - B. Procedural but chibi/head-heavy redesign (big head, tiny body, fewer parts)
   - C. Switch to pre-drawn sprite/frame or Rive art (Capri-style), with the rig kept for poses
   Consider that the pet must stay readable on the transparent always-on-top window, keep the pose rig, size setting, roam/zap movement and silhouette hit-test (`petHit.ts`) working.

## Constraints
- Original art only; no "Claude Code" visuals or naming. Keep the holographic theme and the 3 theme token sets.
- No new global installs; any tool must be a devDependency.
- Do not claim a source says something you did not read. Mark guesses as guesses.
- If something cannot be verified (e.g. the app will not run), say so.

## Output format (Markdown, max ~900 words)
1. **Diagnosis**: 5 bullets, each citing code location.
2. **What the reference does well**: 5 bullets of transferable principles.
3. **Ranked fixes**: table (fix | where | impact | effort | risk).
4. **Recommended direction**: one of A/B/C with a 3-sentence justification.
5. **Proposed proportion spec**: head:body ratio, torso/limb widths as multiples of head width `u`, stroke weights, palette (max 5 colors + 1 accent), light direction.
6. **Next step**: a draft phase file outline for `docs/phases/` (goal, tasks, files, done check) so it can be run in its own session.
7. **Sources**: URLs actually opened.

Stop after delivering this. Do not implement.
