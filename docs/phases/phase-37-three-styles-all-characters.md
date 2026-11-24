# Phase 37 — Three art styles for every character

## Goal
Shard, Volt and Nyx each offer Illustrated, Smooth and Pixel. Smooth and Pixel are baked FROM the Illustrated (Gemini)
art of the same character, not drawn in code. Pixel gets a bigger cell + larger palette (less blocky); Smooth looks cleaner.

## Inputs
- Volt: NEW design, option D (low pigtails, teal ribbons, brown techwear uniform). Sheet generated 2026-11-24 in Gemini
  (chat "Anime Character Sheet Generation"); on-model by eye. Save as `art-src/ai/volt-sheet-d.jpg` ONLY after the owner agrees.
- Nyx: keep `art-src/ai/nyx-sheet.jpg`, no redesign.
- Shard: `resources/mascot/illustrated/` exists; Smooth/Pixel rebuilt from it last.

## Split into sessions (one per step, new session each)
1. **37a Volt clips.** Per clip: new chat, attach the sheet, 6 frames, at most 2 chats at a time (prompts in
   `docs/mascot-ai-prompts.md`, Phase 36 notes). Clips: idle, perch, sleep, walk, happy, wave, dance, think, surprised.
   Add rows to `SHEETS` in `scripts/pack-ai-art.ts`; `npm run pack:ai`. Drop bad frames with `use`.
2. **37b Nyx clips.** Same list from `nyx-sheet.jpg`.
3. **37c Bake script.** Change the Smooth/Pixel bake to derive from the packed illustrated strips: Smooth = downscale + soft
   edge/outline clean-up; Pixel = larger cell (e.g. 96-128 px) and 24-32 colour palette per character with ordered dither
   off, outline kept. Deterministic; Vitest for the palette/quantize helpers; contact sheet in 3 themes.
4. **37d Selector + wiring (DONE 2026-11-24).** Art-style setting becomes per character (3 options each); drop "beta" gating and the
   "Smooth fallback" for clips that now exist; remaining clips (dangle, stretch, tossed, land, laydown) fall back per style.
5. **37e Shard rebuild (DONE 2026-11-24).** Re-bake Shard's Smooth/Pixel from her illustrated strips; remove the code-drawn art path.

## Done check
Mascot panel: pick any of 3 characters × 3 styles, all clips play without a jump; pet window hit area follows the pixels;
typecheck + tests + build green.

## Done (37e)
Typecheck, 498 tests and electron-vite build green. Not run live: pick each character x style in the Mascot panel, check idle/walk/perch/sleep/dance, pet hit area, Nyx hair clipping.
