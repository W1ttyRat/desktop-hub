# Phase 69: Session worktrees

Goal: two sessions in one project can work in parallel without touching each other's files.

## Tasks
- [ ] "New branch" checkbox when starting a session (off by default; a setting makes it the default). When on, the hub
      creates a git worktree on a new branch next to the project (`<project>-worktrees/<branch>`) and the session's
      `cwd` points there
- [ ] Session row and tab show the branch; the Git panel works on the worktree
- [ ] When done: "Merge into <base>" (fast-forward or merge commit, stop on conflicts and show them) and
      "Remove worktree" (asks first when it has uncommitted changes)
- [ ] Non-git projects: checkbox hidden. Worktrees left behind by a crash are listed and can be removed

## Files
`src/main/git/gitRun.ts`, `src/main/git/gitIpc.ts`, `src/shared/git.ts`, `src/main/claude/sessionManager.ts`,
`src/main/store/sessions.ts`, `src/renderer/src/hud/SessionRow.tsx`, `GitPanel.tsx`, `src/shared/ipc.ts`

## Done check
- [ ] Two sessions in one project, one with a worktree: edits land in separate folders; merge and remove work
- [ ] typecheck and tests green; docs updated
