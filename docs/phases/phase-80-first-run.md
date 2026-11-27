# Phase 80: First-run setup

Goal: a new install starts with a short guided setup instead of the full HUD.

## Tasks
- [ ] Steps: sign in (existing auth setup), projects folder, pick a mascot, try voice (optional), done. Skip on every
      step; runs once, can be reopened from settings
- [ ] Mascot introduces itself during the steps; uses the shared card design in all 3 themes
- [ ] Existing installs never see it (mark as done on upgrade)

## Files
`src/renderer/src/App.tsx`, `src/renderer/src/hud/AuthSetup.tsx`, `BootSequence.tsx`, new
`src/renderer/src/hud/FirstRun.tsx`, `src/main/store/settings.ts`

## Done check
- [ ] Fresh user data folder: full flow and skip-all both end on a working HUD
- [ ] typecheck and tests green; docs updated
