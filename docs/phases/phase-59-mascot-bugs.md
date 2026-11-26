# Phase 59: Mascot and pet bugs

Goal: the pet walks and rests normally, nothing clips and the sizes do what their labels say.

## Tasks
- [ ] Stuck left / right bounce with no walk animation (HUD minimized; all three characters; stays after music is
      stopped). Likely cause, to reproduce first: the companion forces `dance`, and a forced pose overrides `walking` in
      `pet.tsx`. Walking must beat dancing, and dancing resumes afterwards
- [ ] Find why it still counts as playing after the music stops: any Windows media session with status Playing counts
      (a browser tab is enough). Also check for a stale `playing` flag when the media poll or host is turned off
- [ ] Remove the hologram backdrop (rings, particles, scanlines, sweep) everywhere, with its setting
- [ ] Nyx's hair clips at the frame edge when tilting left or right (Live2D and drawn styles). Check Shard and Volt too;
      keep hit-test and perch geometry correct if the canvas gets wider
- [ ] `pet size` seemed to do nothing while `roaming size` resized the visible mascot. Verify with the pet visible and
      fix it if broken. Rename the sliders to say where they apply (app panel, walking inside the app, desktop mascot
      when the app is minimized)

## Files
`src/renderer/src/pet.tsx`, `src/main/windows/companion.ts`, `pet.ts`, `src/main/desktop/hostScript.ts`,
`src/renderer/src/mascot/SpriteMascot.tsx`, `HologramLayer.ts`, `holoSetting.ts`, `SizeControls.tsx`,
`live2d/live2dPlayer.ts`, `src/shared/live2d.ts`, `rig.ts`

## Done check
- [ ] With music playing, then stopped, the minimized pet strolls with the walk animation and returns to idle
- [ ] Each character tilted fully both ways at the smallest and largest size: nothing cut off
- [ ] Each size slider visibly changes the place its label names
- [ ] typecheck and tests green; docs updated (including the Nyx hair line in OPEN-ITEMS)
