# src/main/claude

- `sdkPaths.ts` — path to the SDK's native `claude.exe` (dev: node_modules; packaged: `app.asar.unpacked`). Always pass it.
- `childEnv.ts` — pure env builder. `env` REPLACES the child env, so it spreads `process.env`; mode (b) strips API key vars.
- `auth.ts` — auth mode (a/b), safeStorage key, `ALLOW_LOCAL_LOGIN` gate. Secrets never go to the renderer.
- `ping.ts` — one-shot `query()` (connection test, spike). Real tabs use streaming input (phase 3: `sessionManager.ts`).
- `spike.ts` — packaged regression check: `Desktop Hub.exe --spike=local-login` → `userData/spike.log`, ends `SPIKE PASS`.
- `sessionManager.ts` — one tab = one live `query()` fed by an `AsyncQueue` (streaming input); typed `SessionEvent`s out via `emit`; interrupt, `setModel`, resume (`resume` + same cwd), `close`/`closeAll` kill the child. SDK injected (`queryFn`) so it is unit-tested with a mock.
- `mapMessage.ts` — SDK message `content` blocks → transcript items (live and history). `asyncQueue.ts` — the prompt queue.
- `sessionIpc.ts` — IPC handlers (paths must be scanner-listed projects), history load on resume, `closeAllSessions()` on quit.
