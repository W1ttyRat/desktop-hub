# Phase 65: Character signature effects

Goal: each character has its own effect that follows mood and activity.

## Tasks
- [x] Propose one effect per character from its art and confirm before building. Starting ideas: Nyx's halo glows and
      pulses (brighter when thinking, flickers when worried, dim in sleep); Volt electric arcs; Shard floating crystals
- [x] Always subtle in idle; stronger with moods and events (praise, task done, poke)
- [x] Effects follow the head or body through every pose, never clip and never block clicks
- [x] Off switch; off or static in calm mode

## Files
Effects module, `src/renderer/src/mascot/SpriteMascot.tsx`, `characters.ts`, `src/shared/live2d.ts`

## Done check
- [x] Each character in idle, thinking, happy, worried, sleep, walk and perch
- [ ] Idle CPU stays about 2-3% and RAM about 250 MB (the user's measured baseline)
- [x] typecheck and tests green; docs updated

Built (user's choice): Shard has floating crystals around the shoulders, Volt electric arcs on the ribbons and coat
seams, Nyx a glow around her halo. Checked over CDP in dev on the Mascot page preview (2026-11-26): Live2D idle,
think, happy, worried, sleep, walk, perch and lying down, the Illustrated strips, and the off switch. Idle CPU and
RAM were the same with effects on and off (about 3.5% and 820 MB for the whole dev instance), so the packaged baseline
check stays open in OPEN-ITEMS.
