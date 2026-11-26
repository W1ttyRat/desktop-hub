# Phase 61: Terminal in a project session

Goal: open the hub's own terminal from inside a project session.

## Tasks
- [x] Button in the session view that opens and closes an in-app terminal drawer in the session's project folder
- [x] Reuse `TerminalPane` and the same pty id as the project page's shell, so both show one shell and its history
- [x] Resizable, remembered height; keyboard shortcut and command palette entry; closing the drawer keeps the shell
      running

## Files
`src/renderer/src/hud/Chat.tsx`, `TerminalPane.tsx`, `TerminalScripts.tsx`, `Splitter.tsx`, `shellStore.ts`,
`CommandPalette.tsx`, `src/shared/shell.ts`, `terminal.ts`

## Done check
- [x] Open, type, close, reopen and switch session tabs: each project keeps its own shell; chat layout stays usable
- [x] typecheck and tests green; docs updated
