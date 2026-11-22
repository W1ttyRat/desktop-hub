# Phase 13 — Terminal and saved scripts

**Goal:** an in-app terminal in the hub's holographic design, per project, plus commands/scripts saved per project.

## Tasks
- Terminal panel (xterm.js + node-pty, themed with the 3 token sets), opens in the project folder; node-pty is a devDependency/bundled dep rebuilt for Electron (record packaging findings in DECISIONS)
- Saved commands per project: name, command, working dir, run / stop; store in userData (not in the repo)
- Run output in a terminal tab; a script's running/exited state shown on the project card (feeds phase 15)
- Security: renderer never spawns processes; main owns the pty, typed IPC only

## Files touched
`src/main/terminal/`, `src/shared/ipc.ts`, `src/renderer/src/hud/` (terminal + scripts panels), `package.json`

## Done check
- [ ] Terminal works in the packaged app (not just dev)
- [ ] A saved script runs, streams output, and can be stopped
