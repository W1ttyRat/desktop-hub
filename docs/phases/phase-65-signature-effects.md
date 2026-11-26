# Phase 65: Character signature effects

Goal: each character has its own effect that follows mood and activity.

## Tasks
- [ ] Propose one effect per character from its art and confirm before building. Starting ideas: Nyx's halo glows and
      pulses (brighter when thinking, flickers when worried, dim in sleep); Volt electric arcs; Shard floating crystals
- [ ] Always subtle in idle; stronger with moods and events (praise, task done, poke)
- [ ] Effects follow the head or body through every pose, never clip and never block clicks
- [ ] Off switch; off or static in calm mode

## Files
Effects module, `src/renderer/src/mascot/SpriteMascot.tsx`, `characters.ts`, `src/shared/live2d.ts`

## Done check
- [ ] Each character in idle, thinking, happy, worried, sleep, walk and perch
- [ ] Idle CPU stays about 2-3% and RAM about 250 MB (the user's measured baseline)
- [ ] typecheck and tests green; docs updated
