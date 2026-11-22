# Decisions log

Short entries, newest at the bottom. Format: date — decision — why.

- 2026-11-22 — Electron + React + TS via electron-vite; electron-builder for packaging. — See PLAN.md.
- 2026-11-22 — Claude engine = `@anthropic-ai/claude-agent-sdk` in main, one streaming-input `query()` per tab. — Needed for follow-ups, `interrupt()`, `setPermissionMode()`, `canUseTool`.
- 2026-11-22 — Auth: (a) API key in `safeStorage` (supported); (b) this machine's Claude Code login, personal use only, behind compile-time `ALLOW_LOCAL_LOGIN` (on for `dev` and `build:personal`, off for `build:public`). — SDK terms don't allow third-party apps to offer claude.ai login.
- 2026-11-22 — "Always allow" rules live in the hub's own store per project path as `{ toolName, ruleContent? }`, converted to `allowedTools` strings at session start; never written into other repos' `.claude/`. — Keeps target repos clean.
- 2026-11-22 — Child env always built from `process.env`; mode (b) strips `ANTHROPIC_API_KEY`/`ANTHROPIC_AUTH_TOKEN`. — A stray env key must not override the login.
- 2026-11-22 — Pre-commit hook via `simple-git-hooks` blocks staged `sk-ant-` strings. — Project-local tooling, no global installs.
- 2026-11-22 — **SDK packaging (spike result, SDK 0.3.330 / CLI 2.1.330, Electron 45.4.1, electron-builder 26.18):**
  `query()` spawns a **native `claude.exe`** (~370 MB) from the optional dep `@anthropic-ai/claude-agent-sdk-win32-x64`
  (resolved with `require.resolve` from the SDK module). No cli.js, no Node → **`ELECTRON_RUN_AS_NODE` not needed**.
  Fix: `asarUnpack: node_modules/@anthropic-ai/claude-agent-sdk-win32-*/**` and always pass
  `pathToClaudeCodeExecutable` (`src/main/claude/sdkPaths.ts`). Packaged spike: reply received, Bash `git --version` works.
- 2026-11-22 — **`query({ env })` REPLACES the child env** (not merged). Source: `sdk.mjs` does `env ? {...env} : {...process.env}`;
  `.d.ts` says so; empirically a parent-only var was `unset` in the child. → `buildChildEnv()` always spreads `process.env`.
- 2026-11-22 — `apiKeySource` on the init message is what the CLI *reports* (`none` with the login, `ANTHROPIC_API_KEY`
  with an env key); it is not proof of which credential authenticated. Our mode (b) stripping keeps it `none`.
- 2026-11-22 — **OPEN RISK (mode a + public gate): an invalid env key falls back to the stored claude.ai login.**
  Experiment: dummy `ANTHROPIC_API_KEY` + normal config dir → `pong` (success, `apiKeySource=ANTHROPIC_API_KEY`);
  same dummy key + empty `CLAUDE_CONFIG_DIR` → "Invalid API key"; no key + empty config dir → "Not logged in".
  Consequences: on a PC with Claude Code logged in, mode (a)'s "Test connection" passes with any key, usage may hit the
  subscription, and `build:public` doesn't fully prevent claude.ai-login use. Possible fix: isolated `CLAUDE_CONFIG_DIR`
  for mode (a), which conflicts with `settingSources: ['user', …]` (user CLAUDE.md, skills, MCP). Decide in phase 3/4.
- 2026-11-22 — Main process is ESM (`"type": "module"`; SDK and electron-store 12 are ESM-only); preload is CJS
  (`index.cjs`) because `sandbox: true` requires it. SDK stays external (not bundled).
- 2026-11-22 — `ALLOW_LOCAL_LOGIN` from electron-vite `mode`: `dev` (serve) and `--mode personal` → on; anything else → off.
  Off means: local-login UI not bundled (verified by grep of `out/`), main forces stored mode (b) to null and `chooseAuth` throws.
- 2026-11-22 — Window close (✕) hides the HUD to the tray; tray "Quit" exits. Single-instance lock; second launch shows the HUD.
- 2026-11-22 — electron-builder: `signAndEditExecutable: false` for now (no cert); caches in project `.cache/` via `scripts/build.mjs`.
- 2026-11-22 — npm 11 gates dependency install scripts; Electron downloads its binary lazily on first run, the git hook is
  installed by the root `postinstall` (fallback: `npx simple-git-hooks`).
- 2026-11-22 — Installed SDK `PermissionMode` = `default | acceptEdits | bypassPermissions | plan | dontAsk | auto` (for phase 4).
- 2026-11-22 — **Project root = `%USERPROFILE%\Documents` only** (user's choice), not `app.getPath('documents')`:
  on this PC that known folder is redirected to `OneDrive\Dokumendid` (9 folders, mostly app data) while the projects
  live in `C:\Users\poisi\Documents` (68). Other locations are added as manual folders. The scanner still accepts
  several roots (`documentsDirs`) if that ever changes.
- 2026-11-22 — Scanner reads exactly one level (`readdir` of each root; manual folders are only `stat`ed), so it never
  enters `node_modules`. Skipped names: dot-folders, `node_modules`, `$Recycle.Bin`, `System Volume Information`.
  Symlinks/junctions count only if they point at a listable folder: Windows' legacy `My Music`/`My Pictures`/`My Videos`
  junctions fail `readdir` with EPERM and drop out; deliberate project symlinks still show.
- 2026-11-22 — chokidar 6 (ESM, Node ≥ 22.22) in `dependencies`, `depth: 0`, `ignoreInitial`, `followSymlinks: false`;
  events only trigger a 300 ms debounced rescan pushed on `projects:changed`. An `error` handler keeps EPERM from crashing main.
- 2026-11-22 — Project prefs in their own electron-store file `projects.json` (`manualFolders`, `pinned`, `hidden`,
  resolved paths, matched case-insensitively on Windows). `clearInvalidConfig: true`: a corrupt file resets instead of
  breaking the list. Main only accepts paths the scanner currently lists; manual add goes through main's folder picker.
