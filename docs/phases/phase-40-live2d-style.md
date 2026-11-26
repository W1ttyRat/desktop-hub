# Phase 40: Live2D art style (built 2026-11-25)

Goal: Shard and Volt selectable as `live2d` in the Mascot panel, roaming layer and pet window. Nyx has no model.

## How it works
1. **Rendering: blit, not replace.** New `src/renderer/src/mascot/live2d/`. Pixi renders one shared offscreen WebGL canvas
   per window (one renderer for all models: the Cubism shader singleton breaks in a second context); `SpriteMascot` draws it into its 2D canvas where `drawSprite` is called. Glitch, zap, hologram, facing,
   size and pet geometry stay unchanged. Feet land on `SHARD_AXIS_FRAC` / `GROUND`. Loaded by dynamic import, so
   nothing is loaded for the other styles.
2. **CSP unchanged.** `@pixi/unsafe-eval` 6.5.10 replaces the `new Function` in `@pixi/core`; Core's wasm runs under
   `wasm-unsafe-eval`, which index/pet already allow. No `unsafe-eval`, no `blob:`. Sandbox stays on.
3. **Dependencies** (pinned): `@pixi/*` 6.5.10 pieces + `@pixi/unsafe-eval` 6.5.10, `pixi-live2d-display` 0.4.0 (MIT).
   It wrongly lists `gh-pages` as a dependency; `overrides` lifts that to a version without the critical advisories.
4. **Cubism Core**: plain `<script src>` from our own bundle, loaded before the library (it throws without Core).
   Tracked in `resources/live2d/core/` (user decision, private repo) and bundled in every build. Review the licence
   before the repo or a build goes public.
5. **Model files**: copied to `resources/live2d/<char>/`, found with `import.meta.glob(...?url)`, so Vite packages them
   and a missing file is an empty glob. Settings object built with the resolved URLs (hashed names break relative paths).
6. **Setting**: `MascotStyle = ArtStyle | 'live2d'` per character (same localStorage keys). `ArtStyle` itself stays, so
   strips and drawing code are untouched. Nyx never lists Live2D.
7. **Fallback**: no Core, no model, WebGL or load error: that character draws Illustrated, with one console warning and
   a hint in the panel.
8. **Motion**: pure, tested `src/shared/live2d.ts`: gaze, springs, breath and blink from the pet renderers with
   per-character gains; visemes open the mouth; mood sets brows and Mouth Form; sleep closes the eyes. `clipMotion`
   moves the whole body for walk, dance, dangle, tossed and so on.
9. **Hit-test**: the rendered frame is sampled into a small alpha grid about 5 times a second and read by `live2dHit`.
   The roaming layer keeps its current box hit (`roam-hit`).

## Known limits
- (As built in phase 40; phases 42-44 changed this for Shard.) Front view, standing only: perch, lie down and walk have no real leg motion. Perch, laydown, laydown_sleep and sleep
  show the character's Illustrated strip when that clip has art; otherwise the standing model with `clipMotion`.
- No theme recolour on Live2D. No per-joint physics beyond the springs.

## Done check
- [x] Shard and Volt as Live2D in the roaming layer and Mascot panel (dev, real components mounted in a throwaway
  profile that was not signed in) and in the real pet window (dev and packaged); switching, fallback and Nyx checked
- [x] `build:personal --dir` checked (file:// loading, no CSP errors)
- [x] Pet hit-test against drawn pixels: about 97% of sampled points agree (the rest are edge cells)
- [x] typecheck and tests green, docs updated
- Shard, phase 41 pre-check (2026-11-25): four faults fixed, see `phase-41-shard-live2d-check.md`; hand check passed.
  Known limit: perch shows the Illustrated art (until phase 43).
  Known limit: Shard has no lie-down strip, so a nap shows the standing model with closed eyes (until phase 44).
- [ ] By hand in the signed-in app: gaze in the pet, drag springs, click and drag, perch / sleep switching
  (Shard passed in phase 41; Volt is phase 45: pre-checked, hand check open)
