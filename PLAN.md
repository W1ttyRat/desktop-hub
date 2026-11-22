# Desktop Hub — plan

## Context
A Windows desktop app that lists all projects in your Documents folder (plus folders you add by hand), opens a full-power Claude session per project (same tools, settings and permission modes as Claude Code), and wraps it all in a futuristic HUD. The HUD has an original holographic mascot that also lives on the desktop as a pet. The mascot is inspired by the "AI companion" idea, but its colors, silhouette and movement are original. No assets, names or likeness come from Cyberpunk. The code goes in a private GitHub repo (it may go public later), and there are no store plans.

## Decisions
| Area | Decision |
|---|---|
| App shell | Electron + React + TypeScript (electron-vite) |
| Claude engine | `@anthropic-ai/claude-agent-sdk` in the Electron main process, one `query()` per tab, `cwd` = project folder |
| Input mode | **Streaming input**: each tab's prompt is an `AsyncIterable` (async generator fed by a per-tab message queue). This enables follow-up messages, `interrupt()`, `setPermissionMode()` mid-session and `canUseTool` |
| "Same powers as Claude Code" | Pass explicitly, never rely on defaults: `settingSources: ['user','project','local']`, `systemPrompt: { type: 'preset', preset: 'claude_code' }`, `'Skill'` in `allowedTools`. This loads CLAUDE.md files, skills, commands, MCP servers and permission rules |
| Auth | User picks on first run. **(a) API key** (supported path), stored with Electron `safeStorage`, never committed. **(b) This machine's existing Claude Code login**, with a one-time warning that Anthropic's Agent SDK terms don't allow third-party apps to offer claude.ai login, so it's for personal use only. Option (b) sits behind a **compile-time** flag `ALLOW_LOCAL_LOGIN` (electron-vite `define`), **off by default**. With it off, the (b) code isn't in the build at all; your own build script and `npm run dev` turn it on (so everyday dev runs don't need an API key); `npm run build:public` leaves it off. **Before the repo goes public, remove (b) or switch the flag off**: a warning isn't enough there. Env handling for the CLI child process: `env` may replace the child's whole environment, so always build it from `process.env`. In (a) it's `{ ...process.env, ANTHROPIC_API_KEY: key }`. In (b) it's `process.env` minus `ANTHROPIC_API_KEY`/`ANTHROPIC_AUTH_TOKEN`, so PATH etc. stay intact and so a stray Windows env key can't silently override the login and bill that key. Low priority while the repo is private |
| Projects | Every top-level folder in `app.getPath('documents')`, plus folders/workspaces you add manually from anywhere; hide/pin |
| Card action (v1) | "Open Claude session". Other card features deferred |
| Sessions | Multiple at once in tabs, history saved and resumable (`resume` with the session id) |
| Permissions | Mirror Claude Code `permissionMode`: `default` (asks), `acceptEdits`, `plan`, `bypassPermissions`, and `auto`/`dontAsk` **only if present in the installed SDK's `.d.ts`**. Switch mid-session with `setPermissionMode()`. Approvals render as HUD panels via `canUseTool`. "Always allow" persists per the "Always allow" storage row. A `PreToolUse` hook also feeds mascot events, because auto-approved calls never reach `canUseTool` |
| Mascot | Hybrid: 2D character + hologram particles/scanlines, driven through a Rive-compatible `MascotController` input interface |
| Mascot location | In the HUD, and as an always-on-top transparent desktop pet when the app is minimized; clicking the pet restores the HUD |
| Personality | Playful, slightly sarcastic one-liners in a speech bubble; real answers stay in the chat panel |
| Persona lines | A local line bank always works. Fresh AI lines are optional: with auth (a), a direct `claude-haiku-5-5` call; with auth (b), a lightweight one-shot SDK `query()` (`settingSources: []`, no MCP servers, no tools, `maxTurns: 1`) with a short timeout. If it's late, the line bank is used instead. Rate-limited |
| "Always allow" storage | Rules go in the **hub's own store** (per project path), in one canonical format: `{ toolName, ruleContent? }`. A small converter turns them into `allowedTools` strings (e.g. `Bash(npm test:*)`) at session start. Mid-session, `canUseTool` checks the hub store first, so rules added during the session apply right away; it may also return `updatedPermissions` with `destination: 'session'` (memory only). The hub never writes `.claude/settings.local.json` into your other repos. Recorded in DECISIONS.md |
| Sessions index | Stores `{ sessionId, cwd, title, lastUsed }`. Resume uses the same `cwd`. If the folder was moved or renamed, the UI explains why resume failed and offers a fresh session |
| Themes | 3 selectable: Violet/Mint, Amber/Ice-blue, Crimson/White |
| Voice | Text first; voice later (interfaces kept ready: `visemeIndex`) |
| Location | `C:\Users\poisi\Documents\desktop-hub` (new, git init) |

## Project-scoped tooling rule
Every skill, plugin, MCP server or tool installed or enabled for this project lives inside `desktop-hub` only. Nothing goes in `~/.claude` or global npm:
- Skills: `.claude/skills/`. MCP servers (e.g. Rive MCP later): `.mcp.json`. Plugins and permissions: `.claude/settings.json`.
- Dev tools are `devDependencies`, run with npm scripts or `npx`. Git hooks use `simple-git-hooks`, a devDependency, so they install with `npm install`.
This rule is written into CLAUDE.md.

## AI context docs (to save tokens)
- `CLAUDE.md` (under ~80 lines): what the app is, stack, commands, folder map, coding and security rules, the tooling rule, and an index of the docs below.
- `docs/STATUS.md`: one line per phase/task, `[ ]` or `[x]`, plus "next up". **Read first.**
- `docs/phases/phase-00-…md` … `phase-10-…md`: goal, tasks, files touched, done check. A session opens only the current phase.
- `docs/ARCHITECTURE.md` (processes, IPC contracts, streaming-input session design, mascot inputs, theme tokens) and `docs/DECISIONS.md` (short decision log).
- Small READMEs only in `src/main/claude/` and `src/renderer/mascot/`.
Rule in CLAUDE.md: STATUS → current phase file → only the files it lists; update STATUS when a task is done.

## Mascot art pipeline
- No Claude plugin creates Rive characters directly. **Rive's official Editor MCP** lets an AI build state machines, layers, states and transitions in a .riv file. The community `rive-mcp` (JSON → .riv) is unverified, so it's only a fallback.
- Art: an AI text-to-vector/SVG generator (chosen in phase 9; the `image-generation` plugin helps write prompts) → SVG → Rive → rig + state machine via the Rive MCP.
- Alternative: the Icons8 plugin's `illustration-animator` turns SVGs into looped Lottie animations. Good for simple loops, but there's no interactive state machine.
- **v1 is a code-drawn mascot** (Canvas/SVG) behind `MascotController` with the inputs a .riv will have: `state` (idle/thinking/talking/worried/happy/sad/sleeping), `emotion`, `isTalking`, `lookX/lookY`, `blink`/`poke` triggers, `visemeIndex`. `@rive-app/react-canvas` swaps in later. The hologram overlay works on top of either renderer.

### References
- Rive Editor MCP: https://rive.app/docs/editor/mcp/integration · https://rive.app/docs/editor/ai/mcp · Rive AI agent: https://rive.app/blog/scripting-with-the-ai-coding-agent
- rive-mcp: https://github.com/odu33104/rive-mcp · Rive mascot setup: https://dev.to/uianimation/copy-this-rive-setup-for-your-ai-app-step-by-step-25oj
- Desktop pets: OpenPets https://github.com/alvinunreal/openpets · Clawd https://github.com/KebeliSamet0/clawd · kika (click-through) https://github.com/MAX-786/kika · PawPause https://github.com/angziii/PawPause
- Agent SDK: https://code.claude.com/docs/en/agent-sdk/overview · https://code.claude.com/docs/en/agent-sdk/permissions

## Architecture
```
main process (Node)
  projects/scanner.ts       app.getPath('documents') top level + manual list; chokidar depth: 0
  claude/sessionManager.ts  per tab: message queue → AsyncIterable prompt → query(); events → IPC;
                            canUseTool → HUD permission request; interrupt/abort on tab close + app quit
  claude/auth.ts            auth mode (a/b), safeStorage key, ALLOW_LOCAL_LOGIN flag
  store/                    electron-store: settings, manual folders, hidden/pinned, session index, theme
  windows/hud.ts            frameless HUD window
  windows/pet.ts            transparent, frameless, alwaysOnTop, skipTaskbar, click-through outside mascot hit area
preload.ts                  typed contextBridge API
renderer (React)
  hud/                      layout, project grid, session tabs, chat, permission panel, theme switcher
  mascot/                   MascotController, CanvasMascot, (later) RiveMascot, HologramLayer, SpeechBubble
  theme/                    3 theme token sets
shared/types.ts             IPC contracts, mascot inputs, session events
```
Session events (thinking, streaming, tool request, done, error, PreToolUse) → `mascotBus` → controller inputs → HUD and pet windows (pet over IPC).

**Note for ARCHITECTURE.md**: `allowedTools` only auto-approves tools. It does **not** restrict which tools Claude can use (use `disallowedTools` for that).

**Tray**: a tray icon with "Show" and "Quit" is always present, so the app stays reachable while the HUD is minimized and the pet has `skipTaskbar`.

**Security**: `contextIsolation: true`, `sandbox: true`, `nodeIntegration: false`; strict CSP; Claude's Markdown is rendered with raw HTML disabled and sanitized; links open via `shell.openExternal` only for allowed `http(s)` URLs, after a check.

## Build phases (each separately testable)
0. **Docs and rules**: git init, `.gitignore` (`.env`, `out/`, `node_modules`, user data), CLAUDE.md, `docs/`, `.env.example`, `.claude/settings.json`, simple-git-hooks pre-commit that blocks `sk-ant-` strings. *Test:* a fresh session knows the next step from STATUS.md alone; committing a fake key is blocked.
1. **Skeleton + packaging spike**: first, a throwaway hello-world `query()` in a **packaged** Electron build with electron-builder. First find out what the installed SDK version actually spawns (a `cli.js` or a platform-specific native binary), then `asarUnpack` exactly that and point the SDK at it. Use `process.execPath` + `ELECTRON_RUN_AS_NODE=1` if it needs Node. Also check how the installed SDK treats `query({ env })` (replace vs. merge); git and Bash must still work in the session. Then the frameless HUD, tray icon, 3 themes + switcher, first-run auth choice screen. *Test:* the packaged app gets a reply from Claude; themes switch; auth choice survives restart; in mode (b), with a dummy `ANTHROPIC_API_KEY` set in the shell, the session still uses the login (only in builds with the flag on).
2. **Project list**: scanner, add/remove manual folders, hide/pin, search, HUD cards. *Test:* all Documents folders appear without crawling node_modules; a manual folder persists after restart.
3. **Claude sessions**: streaming-input sessions per tab, Markdown/code rendering (sanitized), tool-call display, stop/interrupt button, model selector (applied with `setModel()` on the live query), `/command` input, cost per session (`total_cost_usd` from the result message), resume history, process cleanup on tab close and quit. *Test:* read a file in a project; restart and resume; the session sees the project's CLAUDE.md, the global `~/.claude/CLAUDE.md` and your MCP servers; closing tabs leaves no orphaned processes (Task Manager).
4. **Permissions**: mode selector, `setPermissionMode()` mid-session, HUD permission panel (allow / deny / always allow → hub store). Verify mode names against the installed `.d.ts`. *Test:* in `default` mode an edit prompts; "always allow" applies immediately in the same session and persists after restart; unit test for the rule ↔ `allowedTools` string converter and nothing is written into the target repo's `.claude/`; `plan` mode writes nothing.
5. **Mascot core (in-HUD)**: MascotController + CanvasMascot + HologramLayer, idle/thinking/talking. *Test:* debug panel buttons drive every state.
6. **Mascot reactions**, each with its own debug toggle:
   6a Claude activity (thinking, streaming, worried on permission, happy on done, sad on error) · 6b your interactions (eye-follow, poke, drag, petting) · 6c idle life (boredom, wandering, sleep) · 6d system events (time of day, notifications; git/build later).
7. **Persona bubble**: line bank per event + optional fresh lines (per the Persona row), rate-limited. *Test:* bubbles appear for both auth modes and never cover the chat.
8. **Desktop pet mode**: pet window on minimize, drag, click to restore, click-through elsewhere, position remembered, and moved back on-screen if the saved position is no longer visible (e.g. a monitor was unplugged). *Test:* minimize/restore loop; multiple monitors **with different DPI scaling**, including hit-testing near the window edges; unplugging a monitor brings the pet back; tray "Show" always restores the HUD.
9. **Rive swap (later)**: .riv via Rive Editor MCP (configured in project `.mcp.json`) + AI SVG art; RiveMascot on the same inputs.
10. **Voice (later)**: push-to-talk STT, TTS, viseme → `visemeIndex`.

## Notes and risks
- Biggest unknown: running the SDK's CLI inside a packaged Electron app. That's why the phase 1 spike comes first.
- Branding: the SDK guidelines forbid naming the app "Claude Code" or mimicking Claude Code visuals. "Powered by Claude" is fine.
- `bypassPermissions` shows a persistent warning banner in the HUD.

## Verification
- Every phase ends with its done check plus `npm run typecheck` and Vitest tests (scanner, sessionManager with a mocked SDK, mascot state reducer, permission persistence).
- End-to-end: packaged app, 2 project tabs at once, a permission-gated edit in one, the mascot reacting in the HUD and the pet, all 3 themes, quit leaves no stray processes.
