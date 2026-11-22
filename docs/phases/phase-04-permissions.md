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
- [x] In `default` mode an edit prompts (live: Write → permission_request)
- [x] "Always allow" applies immediately in the same session and persists after restart (live: 2nd Write no prompt; new manager over the same store, no prompt)
- [x] Nothing written into the target repo's `.claude/` (live: no `.claude` dir in the temp project after all turns)
- [x] `plan` mode writes nothing (live: Write blocked even with a stored bare `Write` rule)

Not checked by hand: the HUD panel/selector visuals (only typecheck/build + reducer tests).
