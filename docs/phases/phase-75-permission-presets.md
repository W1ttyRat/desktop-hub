# Phase 75: Permission presets

Goal: one named choice per project instead of setting the mode and rules by hand.

## Tasks
- [ ] Presets: Lockdown (plan mode, read-only tools), Guarded (ask for edits and commands), Trusted (accept edits, ask
      for commands), Full (bypass, with a warning). Each maps to a permission mode plus allow / deny rules
- [ ] Pick a preset per project (default Guarded) and override it per session; the active preset shows in the tab
- [ ] Custom changes show as "Custom"

## Files
`src/main/claude/permissions.ts`, `src/main/store/permissions.ts`, `src/main/claude/sessionManager.ts`,
`src/renderer/src/hud/Tabs.tsx`, `ProjectPage.tsx`, `src/shared/ipc.ts`

## Done check
- [ ] Each preset blocks or allows a test edit and command as expected
- [ ] typecheck and tests green; docs updated
