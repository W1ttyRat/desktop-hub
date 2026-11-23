# Mascot style brief: "Shard"

An original holographic netrunner girl drawn from flat, hard-edged polygon shards.
Style inspiration only (faceted low-poly cel look, black vs. neon, glitch effects); no character is copied.

## Shape language
- Everything is a polygon: no curves except tiny glints. Each shard has two flat tones (lit half + shaded half) and a thin ink edge.
- Silhouette: bust framing (head + shoulders) so the face stays readable at 200 px.
- Hair: an asymmetric crest of long blade shards swept up and back to the right, one bang shard on the left, one long lock down the left side. Not a full mane.
- Face: pale, faceted (two-tone split down the nose line), pointed chin. No mask plate.
- Eyes: sharp cat-eye shapes with a long outer flick, diamond iris in the theme's primary color, square glint.
- Mouth: angular: short kinked line at rest, open triangle when happy, polygon opening when talking. Never a zigzag.
- Cyberware: small secondary-colored cheek glyphs, an ear fin behind the right ear that glows while thinking.
- Body: black high collar, angular pauldron shards, one diagonal primary panel across the chest.

## Color
- Theme tokens only: `--primary` (hair, iris, chest panel), `--secondary` (accents, glyphs, ear fin), plus ink `#0c0a14` and a pale face.
- No hardcoded hot pink.

## Motion
- Hair tips sway; head tilts with gaze and wobbles on poke.
- Glitch: RGB-split ghosts in primary/secondary + sliced horizontal offsets. Fires on poke, on state/emotion change, and rarely while idle. Costs nothing when inactive.

## Expressions
neutral, happy (^ eyes, triangle smile), curious (one eye bigger, raised brow, stronger tilt), worried / sad (inner brows up), thinking (eyes up, fin glows, diamonds orbit), sleeping (flat lids, z's), talking (mouth from visemes 0–7).

## Poses (phase 27)
walk (bob + slight lean), run (faster, more lean), sit (squash), sleep (tilt + breathe), wave (rock), think (head tilt), surprised (hop, stretched), stretch (slow grow). All are a canvas transform on the same drawing, anchored at the feet; `facing` mirrors it.
