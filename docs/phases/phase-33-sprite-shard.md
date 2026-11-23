# Phase 33 — Sprite Shard (engine + baked art)

**Goal:** Shard is redrawn in a soft anime style and played back from PNG sprite strips (the technique Capri uses),
instead of being drawn live by code each frame. Two art styles ship, both generated from one drawing: **Smooth**
(baked at full resolution) and **Pixel** (same drawing quantized to a palette with a 1 px outline, scaled up crisp).
(Source: owner request 2026-11-23, "redesign the mascot to use the same tech as capri-desktop, look different but similar".
Decisions: Electron sprite player, not a native C# helper; Shard stays, redrawn; bake + pixel as a setting; AI art in phase 35;
Capri-like behaviours in phase 34.)

## Reference: what Capri does (technique only)
github.com/lachydotmcg/capri-desktop (C# WinForms, PolyForm Noncommercial, fan art of third-party IP).
**Copy no code, art, names or assets.** Principles taken:
- Each animation is one horizontal PNG strip of equal cells (384 px tall); a clip = name, frame count, fps, loops, scale, x/y shift.
- Overlay clips drawn on top of a body clip: blink (+ a glitched blink), mouth (talking). Body clips stay free of eyes/mouth motion.
- Asymmetric clips get their own facing-left art; symmetric ones are mirrored at draw time.
- Rare clips load lazily and are released after ~90 s unused.
- Transparent always-on-top window with per-pixel alpha (our Electron pet window already is one).

## Tasks
1. **Clip manifest** (`src/shared/sprites.ts` + test): `ClipDef { name, frames, fps, loop, anchor: {x, y} (feet point in
   cell px), facingLeft?: 'mirror' | 'own', overlay?: 'eyes' | 'mouth', lazy? }`, `CELL` sizes per style
   (smooth 384 px tall, pixel 96 px tall), and pure helpers: frame index from time, loop/once end, which overlay applies.
2. **New Shard drawing** (`src/renderer/src/mascot/art/drawShard.ts`, shared with the bake script, no DOM imports):
   the redesign from the samples: ~4 heads tall, big cat-eyes with diamond irises, cyan blade-shard hair crest swept
   up-right and one long left lock, pale face, dark high-collar suit with one diagonal primary panel, magenta collar,
   cheek glyphs, boot tops and coat tails. Round limb ends, ink outline, light from upper left (keep `docs/mascot-style.md`
   rules where they still fit, update the rest). Pose input is a small skeleton (reuse `shared/rig.ts` bones where useful).
   Colors are drawn as **fixed key colors** (primary key, secondary key, glow key) so the player can recolor per theme (task 6).
3. **Bake script** (`scripts/bake-mascot.ts`, `npm run bake:mascot`): renders every clip with `@napi-rs/canvas`
   (devDependency, prebuilt, no native build) into `resources/mascot/smooth/<clip>.png` and `resources/mascot/pixel/<clip>.png`
   plus `manifest.json`. Pixel = render small, alpha threshold, snap to the palette, add a 1 px ink outline. Deterministic
   output (same input → same bytes) so git diffs stay quiet. Strips are committed.
4. **Clips for this phase:** `idle` (breathing + hair sway loop), `blink` and `blink_glitch` (eye overlays), `mouth`
   (8 cells = viseme 0–7 overlay), `walk`, `happy` (grin), `worried`, `sad`, `think`, `wave`, `surprised`, `stretch`,
   `glitch` (once), `sleep` (loop) + `wake` (once), `arrive` / `leave` (beam in/out, used by zap). Map every existing
   `MascotState`/emotion and `Pose` (`stand, walk, run, sit, sleep, wave, think, surprised, stretch`) to a clip; `run`
   can be `walk` at higher fps, `sit` reuses the phase-34 perch clip later (until then: idle).
5. **Sprite player** (`SpriteMascot.tsx` + `spritePlayer.ts`): loads strips as `ImageBitmap`, lazy clips released after
   90 s unused, draws body clip → eye overlay (blink on the existing blink counter) → mouth overlay (from `visemeIndex`
   while talking) at the clip's anchor, mirrors for facing left. Integer scaling with smoothing off for Pixel; sizes
   small/medium/large snap to integer multiples there. Keeps the 30 fps cap and pauses when hidden.
6. **Theme recolor:** the bake writes, next to each Smooth strip, a tint-mask PNG (`<clip>.mask.png`: coverage of
   primary in R, secondary in G, glow in B, antialiased edges included). At load, per theme, the player composites
   theme colors through the mask onto a copy of the strip (one pass, cached per theme), so edge pixels blend correctly
   and no wrong-theme fringe remains. Pixel strips are hard-snapped, so they swap palette entries directly (no mask).
7. **Effects stay:** glitch (`glitch.ts`/`glitchPaint.ts`) and zap (`zapPaint.ts`) work on the sprite frame as their
   source image; hologram layer unchanged.
8. **Hit-test from pixels:** a downsampled alpha mask per frame (built once at load) replaces `shardSilhouette()` in
   `petHit.ts`; hover/drag follow the drawn figure exactly.
9. **Setting + cleanup:** Mascot panel "Art style: Smooth / Pixel" (persisted, default Smooth). `Mascot.tsx` uses
   `SpriteMascot`; remove `RiveMascot`, `riveAsset.ts`, `resources/mascot.riv` and the Rive dependency; remove
   `drawShardGirl.ts` once the sprite path works (the rig stays if the bake uses it). Update the mascot README.
10. **Docs:** `docs/mascot-style.md` (new look, sprite pipeline, how to add a clip), DECISIONS (why sprites, why Electron,
    Capri credit as technique inspiration), ARCHITECTURE mascot section.

## Files touched
`src/shared/sprites.ts` (+ test), `src/renderer/src/mascot/` (`SpriteMascot.tsx`, `spritePlayer.ts`, `art/drawShard.ts`,
`Mascot.tsx`, `petHit.ts` (+ test), `CanvasMascot.tsx` removed or reduced, Rive files removed), `scripts/bake-mascot.ts`,
`resources/mascot/**`, `package.json` (script + devDependency, drop Rive), docs listed above.

## Constraints
Original art only; nothing from Capri's repo is copied. No "Claude Code" look or name. Theme tokens only (plus ink/skin).
New dependencies are devDependencies only. Roam, zap/smooth movement, calm mode, size setting, poses, voice visemes,
persona bubble and the pet window keep working. Committed strips stay small (target < 6 MB total for both styles).

## Done check
- [x] `npm run bake:mascot` twice gives identical files; manifest matches the strips
- [x] Every state, emotion and pose shows a clip (debug panel), in Smooth and Pixel, in all 3 themes
- [x] Blink and mouth overlays line up with the face in every body clip; talking mouth follows visemes
- [ ] Facing left looks right (mirror) on walk/zap (mirrored by the existing canvas flip; not looked at live)
- [ ] Pet hover/drag (by hand) hit area follows the drawn pixels; roam feet land on panel edges
- [x] Rive and the old procedural drawer are gone; typecheck, Vitest, build green
- [ ] CPU (by hand) in Task Manager idle and roaming not worse than phase 30 (note the numbers)
