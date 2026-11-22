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

## Done check (run 2026-11-22)
- [x] Packaged app gets a reply from Claude — `release/win-unpacked/Desktop Hub.exe --spike=local-login` →
      `hello ok=true text="pong"`, `bash ok=true text="git version 2.52.0.windows.1"`, `SPIKE PASS` (userData/spike.log)
- [x] Themes switch (and persist) — clicked all 3 swatches in dev (screenshots); `settings.json` → `crimson-white`;
      packaged app relaunched in Crimson
- [x] Auth choice survives restart — chose local login in dev, packaged relaunch opened straight on the HUD
- [x] Mode (b) with dummy `ANTHROPIC_API_KEY` + `ANTHROPIC_AUTH_TOKEN` in the shell → packaged spike still
      `apiKeySource=none`, child has no key, `SPIKE PASS`
- [x] `build:public` bundle contains no local-login UI (`PERSONAL USE ONLY` absent from `out/`, present in personal);
      main has `LOCAL_LOGIN_AVAILABLE = false` and rejects mode (b)
- [x] `npm run typecheck` clean; `npm run test` 5/5 (childEnv)
- [x] Tray: ✕ hides HUD (process alive, no window); tray icon click restores it. Tray right-click → Quit not driven
      (taskbar is click-only for the automation); verify by hand
- [ ] API-key mode (a) end-to-end not tested — no API key available. Unit-tested env only.
- [ ] NSIS installer (`npm run build:personal` without `--dir`) not built yet; spike used `--dir`.

## Findings
- SDK 0.3.330 spawns native `claude.exe` from `@anthropic-ai/claude-agent-sdk-win32-x64` (no Node →
  no `ELECTRON_RUN_AS_NODE`). Unpack that package and pass `pathToClaudeCodeExecutable` (`src/main/claude/sdkPaths.ts`).
- `env` replaces the child environment (source + empirical). Always build from `process.env` (`childEnv.ts`).
- `apiKeySource` is only what the CLI reports (`none` / `ANTHROPIC_API_KEY`), not proof of the credential used.
- **Open risk:** an invalid env key silently falls back to the stored claude.ai login when the normal config dir is used
  (dummy key → `pong`; same key with empty `CLAUDE_CONFIG_DIR` → "Invalid API key"). Mode (a) can't be validated on a
  logged-in PC and the public gate is incomplete. See DECISIONS; decide the fix in phase 3/4.
- `npm run spike` script is untested as an npm script (the same steps were run by hand).
- Packaged unpacked app is ~733 MB (claude.exe ~370 MB + Electron).
- Stopping `npm run dev` from a tool leaves electron.exe children holding the single-instance lock; kill them before
  launching the packaged app.
