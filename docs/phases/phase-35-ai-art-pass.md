# Phase 35 — AI art pass (optional third style)

**Goal:** a hand-drawn-looking third art style, "Illustrated", made with a free AI image generator and packed into the
same strip format, so any clip can use AI frames while the baked Smooth/Pixel clips stay the fallback.
(Source: owner request 2026-11-23: "give prompts yourself to the AI image generators; use my browser and Google login
unless there is a paywall or something costs real money". No free image-generation MCP connector was found in the
registry on 2026-11-23 (an Adobe connector is listed; pricing not checked, likely paid), so generation goes through the browser.)

## Rules for this phase
- Use the owner's existing sign-in in the browser (built-in browser, or Claude in Chrome if they ask). Never type a
  password; if a sign-in is needed, the owner does it.
- **Free tiers only.** Stop and ask on any paywall, trial, credit purchase or "upgrade" prompt. Accepting a site's terms
  needs the owner's yes first.
- Each image download needs the owner's OK (file name, source, size); a batch can be approved at once.
- Generated images go to `art-src/ai/` (gitignored raw files); only the packed strips are committed.
- Original character only: prompts never name existing characters, artists, games or Capri.

## Tasks
1. **Generator check:** try Google Gemini (gemini.google.com, image generation on the free tier) first; note the daily
   limit, output size, and whether it can keep a character consistent from a reference image. Fall back to another
   free option only if Gemini can't do it. Log the result in DECISIONS.
2. **Character sheet:** generate the reference sheet (front + 3/4, neutral pose) from the phase-33 look; the owner picks
   one; it becomes the reference image for every later prompt.
3. **Prompts per clip** (extend `docs/mascot-ai-prompts.md`, which already has the sheet + first clip prompts): one prompt per clip from the phase 33/34 list with frame count,
   "same character as the reference", "N equal cells in one row", "identical scale and position", "transparent or flat
   magenta background". Start with the few clips that read best as stills: `idle` (4-6 frames), `perch`, `sleep`, `happy`,
   `wave`, `dangle`.
4. **Pack script** (`scripts/pack-ai-art.ts`, devDependency `@napi-rs/canvas`): slice a sheet into cells, remove the
   flat background (chroma key + edge cleanup), align every frame by its feet anchor and head top, scale to the 384 px
   cell, build the tint mask (cyan/magenta/glow coverage, as in phase 33) so theme recolor still works, write
   `resources/mascot/illustrated/`.
   Fold the cut logic of `scripts/cut-ai-mascots.py` (system Python, a stopgap that breaks the project-scoped
   tooling rule) into this script, then delete the Python script.
5. **Manifest fallback:** a clip missing from `illustrated` falls back to `smooth`; eye/mouth overlays fall back too
   (or are disabled for illustrated clips whose faces don't match, set per clip in the manifest).
6. **Setting:** "Art style" gets "Illustrated (beta)" once at least `idle`, `perch` and `sleep` exist.

## Files touched
`docs/mascot-ai-prompts.md`, `scripts/pack-ai-art.ts`, `resources/mascot/illustrated/**`, `src/shared/sprites.ts`
(fallback), Mascot setting, `.gitignore` (`art-src/`), DECISIONS.

## Done check
- [x] No money spent, no password typed, every download approved
- [x] Character sheet chosen by the owner; prompts file committed
- [x] At least idle, perch and sleep packed; frames don't jump (feet anchor stable across cells)
- [x] Illustrated style works in all 3 themes (recolor sheet checked); missing clips fall back to Smooth (code path; not seen live)
- [x] Typecheck, Vitest (slicer/anchor helpers), build green
