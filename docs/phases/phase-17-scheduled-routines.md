# Phase 17 — Scheduled routines

**Goal:** recurring jobs, for example a morning briefing of overnight git activity per project.

## Tasks
- [x] `src/shared/routines.ts` (settings, `isDue`, window, briefing builders), `src/main/routines/` (git scan + runner/IPC), `RoutinesPanel` on Home, mascot `briefing` system event
- Scope v1: one built-in routine (git briefing). No Claude call, no custom routines (see DECISIONS)

## Done check
- [x] Enabled routine runs once per day after its time; a PC that was off catches up at next launch
- [x] Run now works; result persisted and shown on Home
- [x] Vitest: due logic, window, parsing, real-git scan; typecheck
- [ ] By hand in the live app: Run now, toast with HUD unfocused, mascot greeting
