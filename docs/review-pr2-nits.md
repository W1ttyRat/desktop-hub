# PR 2 review: nit problems

Minor findings from the review of pull request 2. They come from reading the code.
Items 1 to 4 are from head `2301a47` (no tests were run) and their line numbers refer to that commit.
Items 5 and 6 are from the commits up to `25d2407` (typecheck and tests passed) and their line numbers refer to it.
Neither of them was reproduced.

## 1. Removing a worktree makes its sessions unopenable

- Where: `src/main/claude/sessionManager.ts:124`
- Problem: the session index keeps `worktree` after the worktree is removed. The rows stay listed, and `open` throws
  because the folder is gone, so the sessions can be neither resumed nor read.
- Example: work in a new-branch session, merge it, click "Remove worktree", then "Resume last". It fails with
  "This session ran in the worktree of wt-..., which no longer exists" and shows no history.
- Fix: check whether this is intended. If not, show the history, or mark or fall back those sessions when the worktree
  is removed.

## 2. Clean worktree removal deletes ignored files without asking

- Where: `src/main/git/worktrees.ts:100`
- Problem: the confirmation appears only when `dirty > 0`, which does not count ignored files, and
  `git worktree remove` deletes them without `--force`.
- Example: a session writes `.env.local` in its worktree and commits everything else. The row shows "clean", and one
  click deletes the file for good.
- Fix: list ignored files (other than dependencies and build output) in a confirmation, or always confirm and say they
  will be deleted.

## 3. An unused new tab hides other TypeScript SDK sessions

- Where: `src/main/outside/hubSessions.ts:35`
- Problem: while a new hub tab has no session id, every other `sdk-ts` session is treated as the hub's own and dropped.
- Not verified: that the id arrives (`init` event) only after the first prompt.
- Example: a new hub tab is left idle while another Agent SDK app runs. That app's records are discarded, and a task
  already listed for it is removed.
- Fix: check when `init` arrives, and also match on the working folder.

## 4. New test files lack the header comment

- Where: `worktrees.test.ts`, `hooks.test.ts`, `outsideSessions.test.ts`, `watcher.test.ts`, `speechInput.test.ts`,
  `speech.test.ts`, `wakeSession.test.ts`
- Problem: the user-level rule asks for a short comment at the top of each new code file. `sherpaSpeech.test.ts` has
  its comment below the imports and has `import{` on line 1.
- Fix: add or move the headers and correct the spacing.

## 5. A permission wait can clear too early

- Where: `src/main/outside/outsideSessions.ts:80`
- Problem: any `tool_result` logged after the request ends the waiting state, because results are not matched to the
  tool that asked. Subagent results now count too.
- Example: two subagents run in parallel. One asks for permission, then a tool of the other finishes. The task stops
  showing "waiting" although the request is unanswered.
- Fix: match results to the request. This needs extra data (tool name or ID) from both the hook and the log parser.

## 6. The settings backup is lost after the hook script moves

- Where: `src/main/outside/hooks.ts:164`, `src/main/outside/outsideIpc.ts:67`
- Problem: after a reinstall only the new script path is saved, but the backup is still named after the old path.
- Example: the hook is installed, userData moves, the app restarts and the hook is later switched off. The original
  file is not restored byte for byte and the old backup stays behind. If the original `settings.json` was `{}` or empty,
  it is deleted.
- Fix: rename the backup to the new path's name when reinstalling after a move.
