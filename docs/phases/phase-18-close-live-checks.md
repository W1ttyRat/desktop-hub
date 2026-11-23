# Phase 18 — Close open live checks

**Goal:** hardening pass, no new features. Clear what can be automated; list what only a human can do.

## Tasks
- [x] typecheck + full Vitest green
- [x] `npm run build:public` produces the NSIS installer (phase 1 open item)
- [x] packaged public build starts (smoke: alive after 8 s). `CLAUDE_CONFIG_DIR` isolation is code-verified only (auth.ts:62), not run with a real key
- [x] Remaining by-hand items stay listed in STATUS (mic, hotkey, toast clicks, tray badge, native picker, API-key mode, Outlook mail)

## Done check
- [x] Installer exists in `release/`, public bundle contains no local-login code
- [x] STATUS "Open" lines updated to what is truly still open
