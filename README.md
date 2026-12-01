# Desktop Hub

A personal Windows desktop app: a HUD for your projects, with a Claude session for each one and an animated mascot that
also lives on your desktop. Powered by Claude.

![Short demo: the Home page, git changes, themes, the three Live2D mascots and a game](docs/images/demo.gif)

*A short tour with demo projects.*

- [Features](#features)
- [Requirements](#requirements)
- [Install](#install)
- [Run and build](#run-and-build)
- [Authentication](#authentication)
- [Privacy and security](#privacy-and-security)
- [Project layout](#project-layout)
- [License](#license)

## Features

- **Projects:** lists the top-level folders in `%USERPROFILE%\Documents` plus folders you add, with git activity,
  sorting, filters, pinning and a page per project.
- **Sessions:** Claude Agent SDK sessions in tabs, with resume, permission presets and modes (including plan and bypass), per-project
  "always allow" rules, folder trust and an optional new git branch and worktree for each session.
- **Tools:** a Git panel, a terminal with saved commands, a built-in browser tab, a command palette (Ctrl+K) and a
  global quick-prompt hotkey (Ctrl+Alt+H by default).
- **Overview:** a dashboard with movable panels, usage and plan limits, statistics, routines, an attention report and
  three themes.
- **Alerts:** a tray icon, taskbar status (overlay dot, progress bar, flashing), Windows notifications and optional phone alerts through [ntfy](https://ntfy.sh).
- **Sessions outside the app:** the mascot and task list can follow Claude sessions running elsewhere on the PC.
- **Mascot:** three original characters (Shard, Volt, Nyx) in several art styles, including Live2D, as an in-app
  mascot and an always-on-top desktop pet.
- **Voice:** spoken replies, speech input in English and an optional wake word, processed on your PC.
- **Games:** chess and tic-tac-toe against the mascot.

## Requirements

- Windows (x64)
- [Node.js](https://nodejs.org) 22.12 or newer (CI uses Node 24)
- [Git](https://git-scm.com)
- An Anthropic API key, or for personal builds a Claude Code login on the same PC (see
  [Authentication](#authentication))

## Install

There are no published releases. Build the app from source:

```powershell
git clone https://github.com/W1ttyRat/desktop-hub.git
```

```powershell
cd desktop-hub
```

```powershell
npm ci
```

`npm ci` also installs a git pre-commit hook that blocks staged Anthropic API keys.

## Run and build

| Command | What it does |
| --- | --- |
| `npm run dev` | Runs the app with hot reload. Local login is available. |
| `npm run build:public` | Builds the Windows installer without local login. |
| `npm run build:personal` | Builds the installer with local login, for your own use only. |
| `npm run build` | Compiles the public variant to `out/` without packaging it. |
| `npm run typecheck` | Type-checks the code. |
| `npm test` | Runs the tests. |

The installers are written to `release/`. They are not code-signed.

Natural voices and better speech recognition need models that the app downloads from the
[sherpa-onnx releases](https://github.com/k2-fsa/sherpa-onnx/releases) only when you ask for them. Without them, voice
uses Windows speech.

## Authentication

Choose how to sign in when the app first starts.

- **API key:** your own Anthropic API key. It is encrypted with Electron `safeStorage` and never sent back to the app's
  interface. In a public build, sessions use a separate config folder inside the app's data folder, so your user-level
  Claude settings are not read.
- **Local login (personal builds only):** uses the Claude Code login already on this PC. It exists only in `npm run dev`
  and `build:personal`, because the Claude Agent SDK terms do not allow third-party apps to offer claude.ai login.
  Don't share a personal build.

Usage is billed to, or counted against the limits of, the account you sign in with.

## Privacy and security

- Prompts, and whatever a session reads to answer them, are sent to Anthropic.
- Optional features that send or fetch more:
  - Phone alerts go through an ntfy server (`ntfy.sh` by default). The messages carry no file paths or tool input.
  - Fresh mascot lines make extra Claude requests, which use tokens.
  - Voice models are downloaded from GitHub.
  - The built-in browser tab loads the pages you open in it.
- Voice audio is processed on your PC and not written to disk.
- The PC notification reaction reads only the app and notification ids. The attention report reads notification titles
  and text only if you switch that on, and never saves them or sends them to Claude.
- To follow outside sessions, the app reads the logs in `~/.claude/projects` without changing them. An optional hook,
  off by default, adds one entry to `~/.claude/settings.json` after backing the file up.
- The app keeps its own data outside your project folders (worktree sessions record their base branch in the git
  config). Sessions, the terminal and the Git panel can change your project files. Untrusted folders load only
  user-level Claude settings.
- The interface runs with context isolation, sandboxing, no Node integration and a strict content security policy.
  Markdown from Claude is sanitized.

**Bypass permissions** lets a session act without asking. Use it only if you accept that risk.

## Project layout

| Path | Contents |
| --- | --- |
| `src/main/` | Electron main process: sessions, windows, projects, git, voice and other services |
| `src/preload/` | Typed bridge between the main process and the interface |
| `src/renderer/` | React interface: HUD, mascot, games, charts and themes |
| `src/shared/` | IPC types and pure, tested logic |
| `resources/` | Icon, mascot art and Live2D models |
| `scripts/` | Build, art and secret-check scripts |
| `docs/` | [Architecture](docs/ARCHITECTURE.md), [decisions](docs/DECISIONS.md) and [open items](docs/OPEN-ITEMS.md) |

Built with Electron, React, TypeScript, electron-vite, electron-builder, the Claude Agent SDK and Vitest.

## License

No license has been chosen yet, so no permission to use, copy or distribute this project is granted
([issue 26](../../issues/26)).

Third-party parts keep their own terms. In particular:

- The chess opponent, [Stockfish.js](https://github.com/nmrugg/stockfish.js), is GPL-3.0.
- Live2D Cubism Core (`resources/live2d/core/`) is proprietary software of Live2D Inc. under the
  [Live2D Proprietary Software License Agreement](https://www.live2d.com/eula/live2d-proprietary-software-license-agreement_en.html).
- The voice runtime and models have their own licenses. One question about them is still open (see
  [decisions](docs/DECISIONS.md#voice)).

This is a personal project, not made or endorsed by Anthropic.
