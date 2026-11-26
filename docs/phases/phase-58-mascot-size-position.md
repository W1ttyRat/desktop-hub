# Phase 58: Free mascot and pet size and position

Goal: the user sets how big the mascot is and where it may go. Follows the phase 55 rules.
Today: three fixed scales (`MASCOT_HEIGHTS` in `src/shared/rig.ts`); the pet window is a square of the largest pet
height.

## Tasks
- [x] Size slider per place (panel, roaming layer, pet) with clamped limits; Small / Medium / Large stay as presets;
  migrate the saved scale
- [x] Pet window follows the pet size: geometry, hit-test, perch seat, stroll steps and companion window
- [x] Check Live2D and drawn styles stay sharp at the largest size
- [x] Pet options: opacity, lock position, preferred monitor, allow or block stroll / perch / always on top
- [x] Roaming: allowed side or area, or off; speech bubble size follows the text size from phase 55

## Files
`src/shared/rig.ts`, `src/shared/mascot.ts`, `src/main/windows/pet.ts`, `companion.ts`, `src/main/store/settings.ts`,
`src/renderer/src/pet.tsx`, `mascot/scaleSetting.ts`, `RoamLayer.tsx`, `MascotDebugPanel.tsx`

## Done check
- [x] Smallest and largest pet on two monitors with different DPI: click-through, drag, perch and stroll correct
      (over CDP in dev; real mouse and by-eye checks are in OPEN-ITEMS)
- [x] typecheck, tests and packaged build green; docs updated
