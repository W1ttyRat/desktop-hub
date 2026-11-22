# src/main/claude

- `sdkPaths.ts` — path to the SDK's native `claude.exe` (dev: node_modules; packaged: `app.asar.unpacked`). Always pass it.
- `childEnv.ts` — pure env builder. `env` REPLACES the child env, so it spreads `process.env`; mode (b) strips API key vars.
- `auth.ts` — auth mode (a/b), safeStorage key, `ALLOW_LOCAL_LOGIN` gate. Secrets never go to the renderer.
- `ping.ts` — one-shot `query()` (connection test, spike). Real tabs use streaming input (phase 3: `sessionManager.ts`).
- `spike.ts` — packaged regression check: `Desktop Hub.exe --spike=local-login` → `userData/spike.log`, ends `SPIKE PASS`.
