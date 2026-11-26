# Phase 55: UI scale, appearance settings and window memory

Goal: first step of "the user can edit as much of the GUI as possible" (phases 55-58): global look and size.

## Rules for phases 55-58
- Every customization is saved, has a reset to default, and cannot make the app unusable (clamped values; a keyboard
  shortcut restores the defaults).
- Pure clamp and sanitize functions with tests, as in `src/shared/layout.ts`.
- Keyboard access for anything that can be dragged.

## Tasks
- [ ] "Appearance" section on Home that gathers the look settings (move the existing theme and calm controls there if
  they live elsewhere)
- [ ] UI scale, about 75-175 percent, with Ctrl+plus / minus / 0. Prefer Electron zoom factor over rewriting the
  hard-coded px sizes in `hud.css`; check the embedded browser view bounds (`BrowserTab.tsx`, `browserIpc.ts`),
  terminal, narrow-layout breakpoint and window minimum size at each scale
- [ ] Separate text size for chat and terminal / code
- [ ] Font choice (bundled and system fonts only, no remote content), density (compact / normal / roomy),
  accent colour override on top of the theme with a readable contrast limit
- [ ] Remember HUD window size, position and maximized state; recover when a monitor is gone (reuse the pet's clamp)
- [ ] "Reset appearance" button

## Files
`src/main/windows/hud.ts`, `src/main/store/settings.ts`, `src/shared/`, `src/renderer/src/theme/`,
`src/renderer/src/hud/HudHome.tsx`, `HomeNav.tsx`

## Done check
- [ ] Smallest and largest settings in all three themes: nothing cut off or unreachable; survives a restart
- [ ] typecheck and tests green; docs updated
