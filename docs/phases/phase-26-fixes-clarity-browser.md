# Phase 26 — Fixes, clarity, browser tab, small mascot touches

**Goal:** fix the bugs found while testing the dev app, make unclear panels self-explanatory, mark what uses Claude,
add an in-app browser tab, and add the first small mascot interactions. (Source: user test notes, 2026-11-23.)

## Tasks
1. **Saved shell command keeps the shell usable.** After running a saved command the terminal must accept typing again
   (run it inside an interactive shell session, e.g. write the command into the pty instead of spawning
   `shell -c cmd` that exits/holds stdin). Stop still works; running state on the card still works.
2. **Interrupting a reply is not an error.** When the user stops a reply, the SDK result `error_during_execution`
   must show as "Stopped", not "Turn failed". Only real failures say "Turn failed".
3. **Explain the Routines panel** (the "Morning briefing of git activity" box). Add a one-line description under the
   title: what it does (scans your projects for new commits/uncommitted changes since the last run), when it runs,
   what "missed runs happen when the hub next starts" means. Rename unclear labels, add a "?" info popover.
   Same pass over **Attention report**, Usage and other Home panels: each gets a short "what is this" line.
4. **Mark Claude-using features (dev builds only).** A `usesClaude` flag in a shared registry of features
   (persona fresh lines, commit-message writer, quick prompt, sessions, notes → Claude, any alert/report that calls
   the SDK). In dev (`import.meta.env.DEV`) their labels get a distinct text color + small "Claude" tag. Audit which
   routines/alerts/attention-report sources actually call Claude and write the answer in DECISIONS (expected: none do).
5. **Browser tab.** A tab type next to session tabs: a webview/`WebContentsView` with address bar, back/forward,
   reload, open-in-system-browser. Own partition, `http(s)` only, no Node, strict CSP stays for the HUD itself.
   Opens from the palette ("Open browser") and from links in Claude replies (optional setting).
6. **Praise the mascot.** A button (and palette entry) to give the mascot a compliment / treat; it reacts
   (happy line + animation), goes through the `ReactionGate`, toggle in mascot settings.
7. **Break reminders.** The mascot sometimes suggests a break / stretch / water after long continuous activity
   (default every ~60 min of activity, setting: off / normal / often), uses the gate's important-skip rules lightly
   (never during a running permission prompt), snoozable.

## Files touched
`src/main/claude/` (turn result mapping), terminal/script runner in `src/main/`, `src/shared/` (feature registry),
`src/renderer/src/hud/` (panels, browser tab), `src/renderer/src/mascot/` (praise, break reminder), `docs/DECISIONS.md`

## Done check
- [x] Run a saved command, then type into the same terminal
- [x] Interrupt a reply: shows "Stopped", no error
- [x] Every Home panel has a plain description; Claude-using features are colored in dev, plain in build
- [x] Browser tab loads a page, back/forward/reload work, non-http(s) refused
- [x] Praise button makes the mascot react; break reminder fires (use a debug trigger) and respects the setting
- [x] Vitest for result mapping, feature registry, break-reminder timing; typecheck

Note: ticked from code + tests + build; none of it was run live yet (see STATUS "Open from phase 26").
