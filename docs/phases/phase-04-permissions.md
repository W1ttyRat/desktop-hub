# Phase 4 — Permissions

**Goal:** Claude Code-equivalent permission modes with HUD approvals.

## Tasks
- Verify mode names in the installed `.d.ts` (`default`, `acceptEdits`, `plan`, `bypassPermissions`; `auto`/`dontAsk` only if present)
- Mode selector; `setPermissionMode()` mid-session; `bypassPermissions` shows a persistent warning banner
- `canUseTool` → HUD permission panel (allow / deny / always allow)
- Always-allow store per project path `{ toolName, ruleContent? }` + converter to `allowedTools` strings;
  `canUseTool` checks the store first; may return `updatedPermissions` with `destination: 'session'`
- Vitest: rule ↔ string converter; permission persistence

## Files touched
`src/main/claude/permissions*.ts`, `src/main/store/*`, `src/renderer/src/hud/Permission*`

## Done check
- [ ] In `default` mode an edit prompts
- [ ] "Always allow" applies immediately in the same session and persists after restart
- [ ] Nothing written into the target repo's `.claude/`
- [ ] `plan` mode writes nothing
