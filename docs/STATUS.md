# Status

**Next up:** Phase 1 — skeleton + packaging spike (`docs/phases/phase-01-skeleton-and-spike.md`)

## Phase 0 — Docs and rules
- [x] git init, .gitignore, .env.example, .claude/settings.json
- [x] CLAUDE.md, docs/ (STATUS, ARCHITECTURE, DECISIONS, phases 00–10)
- [x] simple-git-hooks pre-commit blocks `sk-ant-` (verified with a fake key)
- [x] first commit

## Phase 1 — Skeleton + packaging spike
- [ ] scaffold electron-vite + React + TS
- [ ] SDK installed; what it spawns recorded in DECISIONS
- [ ] packaged hello-world `query()` gets a reply
- [ ] `query({ env })` replace vs. merge recorded
- [ ] frameless HUD window + tray (Show / Quit)
- [ ] 3 themes + switcher (persisted)
- [ ] first-run auth choice (a/b) persisted; `ALLOW_LOCAL_LOGIN` compile-time flag
- [ ] done check run

## Phase 2 — Project list
- [ ] scanner, manual folders, hide/pin, search, cards

## Phase 3 — Claude sessions
- [ ] streaming-input tabs, rendering, interrupt, model, commands, cost, resume, cleanup

## Phase 4 — Permissions
- [ ] mode selector, permission panel, always-allow store + converter

## Phase 5 — Mascot core
- [ ] MascotController, CanvasMascot, HologramLayer, debug panel

## Phase 6 — Mascot reactions
- [ ] 6a Claude activity · [ ] 6b interactions · [ ] 6c idle life · [ ] 6d system events

## Phase 7 — Persona bubble
- [ ] line bank, optional fresh lines, rate limit

## Phase 8 — Desktop pet mode
- [ ] pet window, drag, restore, click-through, position memory, multi-monitor/DPI

## Phase 9 — Rive swap (later)
- [ ] RiveMascot on the same inputs

## Phase 10 — Voice (later)
- [ ] STT, TTS, visemes
