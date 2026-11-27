# Phase 70: React to Claude sessions outside the hub

Goal: the mascot and task list also react to Claude Code sessions run in a terminal or another app.

## Tasks
- [ ] Watch the session logs (`~/.claude/projects/**/*.jsonl`) read-only: new tool use, turn finished, error. Map them
      to the existing task tracker and mascot reactions; tasks are marked "outside"
- [ ] Optional hooks (setting, off by default): the hub adds its own hook entries to the user-level
      `~/.claude/settings.json` (never into a repo's `.claude/`, so no repo gets a git diff). Hooks only send events
      to the hub (local named pipe) for live "waiting for permission" signals. Back up the file before the first
      write, merge entries without touching others, and remove them cleanly when the setting is turned off
- [ ] Update the security rule in `CLAUDE.md` and log the decision in `docs/DECISIONS.md`

## Files
new `src/main/outside/` (watcher, parser, hooks installer), `src/main/tasks/tracker.ts`,
`src/renderer/src/mascot/director.ts`, `src/shared/tasks.ts`, `src/shared/ipc.ts`

## Done check
- [ ] A terminal Claude session makes the pet react and shows in the task list; hooks on and off leave
      `settings.json` as it was apart from the hub's own entries
- [ ] typecheck and tests green; docs updated
