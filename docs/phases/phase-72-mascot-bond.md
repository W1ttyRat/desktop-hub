# Phase 72: Mascot bond

Goal: the mascot feels like it knows you over time.

## Tasks
- [ ] Bond meter per character: grows with time together, finished sessions, pats and games; decays slowly when away.
      Shown on the Mascot page
- [ ] Head pats: stroking the head (mouse moves over it while pressed) plays a happy reaction; higher bond unlocks
      more reactions and lines
- [ ] Mischief mode (setting, off by default): now and then the pet steals the cursor for a moment, hides behind a
      window or nudges one, never during typing or a full-screen app
- [ ] Persona prompt gets the bond level

## Files
`src/shared/mood.ts`, new `src/shared/bond.ts`, `src/renderer/src/mascot/director.ts`, `RoamLayer.tsx`,
`src/main/claude/persona.ts`, `src/renderer/src/mascot/page/`, `src/main/store/settings.ts`

## Done check
- [ ] Pats, bond changes and mischief checked for all characters
- [ ] typecheck and tests green; docs updated
