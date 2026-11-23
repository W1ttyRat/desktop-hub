# Mascot style brief: "Shard"

An original holographic netrunner girl drawn from flat, hard-edged polygon shards.
Style inspiration only (faceted low-poly cel look, black vs. neon, glitch effects); no character is copied.

## Shape language
- Phase 32: angular shards for hair, eyes, collar, pauldrons and glitch (the shard theme), but curves are allowed where the body needs softness: rounded limb ends, the face contour, torso, boots and hands (`path(..., round)` / `segment`). Each shape has two flat tones (lit + shaded) and an ink edge: outer contour about 0.05u, inner lines about 0.025u.
- Light rule: key light from the upper left, shade on the lower right, a thin rim glow in the theme glow colour on the right edge of limbs, torso and face.
- Silhouette (phases 29, 32): full body, slim and tapered, head to boots about 3.8 heads tall, head about 1.0u wide (u = head width = 0.3 of the canvas width), shoulders 1.0u narrowing to a 0.6u waist, thigh 0.26u tapering to 0.10u at the shin, boots 0.28u, pauldrons 1.3u and hair 1.9u across at most. All numbers live in `SHARD_DIMS` / `BONES` in `src/shared/rig.ts`. Canvas aspect 1.55 (height / width), soles at the bottom edge.
- Body parts are separate transforms: head, torso (leans around the hip), two arms (sleeve + forearm + pale diamond hand), two legs (thigh, shin, knee-pad diamond, boot). A waist/hip shard line sits under the chest panel; long coat tails are shard polygons hanging from the hips at both sides and swing with movement.
- Hair: an asymmetric crest of long blade shards swept up and back to the right, one bang shard on the left, one long lock down the left side. Not a full mane.
- Face: pale, faceted (two-tone split down the nose line), pointed chin. No mask plate.
- Eyes: sharp cat-eye shapes with a long outer flick, diamond iris in the theme's primary color, square glint.
- Mouth: angular: short kinked line at rest, open triangle when happy, polygon opening when talking. Never a zigzag.
- Cyberware: small secondary-colored cheek glyphs, an ear fin behind the right ear that glows while thinking.
- Body: black high collar, angular pauldron shards, one diagonal primary panel across the chest, black coat/suit with secondary-color cuffs and boot tops. Same two-tone flat shards, theme tokens only (no new hardcoded colors besides ink and skin).

## Color
- Theme tokens only: `--primary` (hair, iris, chest panel), `--secondary` (accents, glyphs, ear fin), plus ink `#0c0a14` and a pale face.
- No hardcoded hot pink.

## Motion
- Hair tips sway; head tilts with gaze and wobbles on poke.
- Glitch: RGB-split ghosts in primary/secondary + sliced horizontal offsets. Fires on poke, on state/emotion change, and rarely while idle. Costs nothing when inactive.
- **Zap travel (phase 30, default):** it never slides. Three beats: wind-up (RGB split, sliced bands, shrinks to a thin line, ~160 ms), a blank gap with a few static scanlines (60-150 ms, nothing drawn), then a scanline reveal from the top with a bright edge and a floor shock ring (~240 ms). Long hops may stutter through 2-3 micro-teleports, or land short and settle with a tiny hop. A faint afterimage fades at the old spot in ~300 ms. **Calm** mode: single, slower zaps, softer glitch, no static, no afterimage, never more than ~3 flashes per second. Setting `smooth` brings back the phase-27 walk/jump.

## Expressions
neutral, happy (^ eyes, triangle smile), curious (one eye bigger, raised brow, stronger tilt), worried / sad (inner brows up), thinking (eyes up, fin glows, diamonds orbit), sleeping (flat lids, z's), talking (mouth from visemes 0–7).

## Poses (phase 27, reworked in phase 29)
A 2D skeleton (`src/shared/rig.ts`): hip, shoulders, elbows, knees, driven by per-pose keyframes and eased toward the target so poses glide. Walk/run swing legs and arms (knees bend, run leans and hops); sit/sleep drop the hips with knees out (sleep also slumps); wave raises one arm and flaps the forearm; think brings a hand to the chest and tilts the head; surprised throws both arms up and hops; stretch raises both arms and leans back; stand breathes. Feet stay anchored: the hip height is solved from the legs so the lowest sole is always on the ground line. `facing` mirrors the whole canvas.

## Phase 33 update: sprite Shard (supersedes the polygon look above where they differ)
Shard is redrawn softer and baked to PNG strips. Still original, still the same cyan-blade-hair netrunner:
- **Proportions:** about 4.5 heads tall with a big head (`HEAD` 1.35 u), slim tapered torso, round capsule limbs (pale thighs and shins, dark sleeves with magenta cuffs, small pale hands), dark boots with a magenta cuff and white sole. Rig numbers still come from `shared/rig.ts`; the figure scale is `UNIT_FRAC` (0.23 of the cell width) in `art/drawShard.ts`.
- **Face:** pale, pointed chin, big cat-eyes (white, diamond iris in the primary key, square glint, thick upper lash with an outer flick), small kinked mouth, secondary cheek glyphs, small ear fin that glows while thinking. Face skin is flat so the blink and mouth overlay patches blend in.
- **Hair:** back mass, four crest blades swept up-right, one long left lock, three fringe shards; rim light in the glow key.
- **Colours:** three fixed KEY colours (`shared/recolor.ts`: primary cyan, secondary magenta, glow) plus ink, suit, skin and white. They are recoloured per theme at load (tint mask for Smooth, palette swap for Pixel), so never add other theme-dependent colours to the drawing.
- **Light:** upper left, flat shade overlay on the lower right, thin glow rim.
- **Pipeline:** `npm run bake:mascot` (deterministic) writes `resources/mascot/{smooth,pixel}/<clip>.png`, Smooth `.mask.png` tint masks and `manifest.json`. Body clips contain eyes and a resting mouth; `blink`, `blink_glitch` and `mouth` (8 visemes) are overlays drawn at the per-frame face anchor, only on clips whose `overlays` flags allow (happy, wave, sleep, surprised, wake already hold their own face). Pixel = the same drawing at a quarter size (62x96), alpha thresholded, snapped to a 13-colour palette with a 1 px ink outline, drawn at whole device pixels with smoothing off.
- **Clips:** idle, blink, blink_glitch, mouth, walk (run = faster walk), happy, worried, sad, think, wave, surprised, stretch, glitch, sleep, wake (plays once when leaving sleep), arrive, leave. `glitch`, `arrive` and `leave` are baked but not wired yet (the live glitch/zap passes still do those; phase 34 uses arrive/leave for beam in/out). `sit` shows idle until the phase 34 perch clip.
- **Review:** `npm run sheet:mascot -- <out.png> [clips] [frame]` renders a contact sheet of clips x style x 3 themes with overlays composited.
