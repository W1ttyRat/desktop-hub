# Phase 0 — Docs and rules

**Goal:** a fresh session knows what to do from STATUS.md alone; secrets can't be committed.

## Tasks
- git init; `.gitignore` (`.env`, `out/`, `dist/`, `node_modules`, user data)
- `CLAUDE.md` (<80 lines), `docs/STATUS.md`, `docs/ARCHITECTURE.md`, `docs/DECISIONS.md`, phase files 00–10
- `.env.example`, `.claude/settings.json`
- `simple-git-hooks` (devDependency) pre-commit running `scripts/check-secrets.mjs` (blocks staged `sk-ant-`)
- first commit

## Files touched
`.gitignore`, `.env.example`, `.claude/settings.json`, `CLAUDE.md`, `docs/**`, `package.json`, `scripts/check-secrets.mjs`

## Done check
- [x] Staging a file containing a fake `sk-ant-…` string → `git commit` is rejected (verified 2026-11-22)
- [x] First commit exists; `git status` clean

Note: npm 11 gates dependency install scripts (`allowScripts`). If the hook is missing after a fresh clone,
run `npx simple-git-hooks`.
