# Phase 1 — Skeleton + packaging spike

**Goal:** a packaged Windows build can talk to Claude; HUD shell, tray, themes, first-run auth choice.

## Tasks
1. Scaffold electron-vite + React + TS; install `@anthropic-ai/claude-agent-sdk`.
2. Read the installed `.d.ts`; find what `query()` spawns (cli.js or native binary).
3. Throwaway hello-world `query()` in a **packaged** electron-builder build: `asarUnpack` exactly what the SDK
   spawns and point the SDK at it (`pathToClaudeCodeExecutable`); `process.execPath` + `ELECTRON_RUN_AS_NODE=1`
   only if it needs Node.
4. Check `query({ env })`: replace vs. merge. git and Bash must still work in the session.
5. Frameless HUD window, tray (Show / Quit).
6. 3 themes (Violet/Mint, Amber/Ice-blue, Crimson/White) + switcher, persisted.
7. First-run auth choice: (a) API key in safeStorage, (b) local login behind compile-time `ALLOW_LOCAL_LOGIN`
   (on for `dev` and `build:personal`, off for `build:public`). One-time warning for (b).

## Files touched
`package.json`, `electron.vite.config.ts`, `electron-builder.yml`, `src/main/**`, `src/preload/**`,
`src/renderer/**`, `src/shared/**`, `docs/DECISIONS.md`

## Done check
- [ ] Packaged app gets a reply from Claude
- [ ] Themes switch (and persist)
- [ ] Auth choice survives restart
- [ ] Mode (b) with a dummy `ANTHROPIC_API_KEY` in the shell still uses the login (flag-on builds only)
- [ ] `build:public` bundle contains no local-login code
- [ ] `npm run typecheck` + `npm run test` pass

## Findings
(filled in during the spike)
