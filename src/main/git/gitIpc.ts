import { existsSync } from 'node:fs'
import { BrowserWindow, ipcMain } from 'electron'
import { IPC } from '@shared/ipc'
import { cleanCommitMessage, commitMessagePrompt, type GitAction, type GitMessageResult } from '@shared/git'
import { childEnvForCurrentAuth } from '../claude/auth'
import { oneShot } from '../claude/ping'
import { PERSONA_MODEL } from '../claude/persona'
import { listKnownProjectPaths } from '../projects/service'
import { recordOneShot } from '../usage/usageIpc'
import * as g from './gitRun'

async function projectPath(raw: unknown): Promise<string> {
  const known = await listKnownProjectPaths()
  if (typeof raw !== 'string' || !known.includes(raw) || !existsSync(raw)) throw new Error('Unknown project')
  return raw
}

function changed(path: string): void {
  for (const w of BrowserWindow.getAllWindows()) if (!w.isDestroyed()) w.webContents.send(IPC.gitChanged, path)
}

export function registerGitIpc(): void {
  ipcMain.handle(IPC.gitStatus, async (_e, p: unknown) => g.status(await projectPath(p)))
  ipcMain.handle(IPC.gitBranches, async (_e, p: unknown) => g.branches(await projectPath(p)))
  ipcMain.handle(IPC.gitLog, async (_e, p: unknown) => g.log(await projectPath(p)))
  ipcMain.handle(IPC.gitStashes, async (_e, p: unknown) => g.stashes(await projectPath(p)))
  ipcMain.handle(IPC.gitDiff, async (_e, p: unknown, file: unknown, staged: unknown) =>
    g.diff(await projectPath(p), file, staged === true)
  )
  ipcMain.handle(IPC.gitRun, async (_e, p: unknown, action: unknown) => {
    const cwd = await projectPath(p)
    if (typeof action !== 'object' || action === null) throw new Error('Invalid git action')
    const r = await g.run(cwd, action as GitAction)
    changed(cwd)
    return r
  })
  ipcMain.handle(IPC.gitSuggestMessage, async (_e, p: unknown): Promise<GitMessageResult> => {
    try {
      const cwd = await projectPath(p)
      const { stat, diff } = await g.stagedDiff(cwd)
      if (!diff.trim()) return { ok: false, error: 'Nothing is staged.' }
      const { env } = childEnvForCurrentAuth()
      const r = await oneShot(
        commitMessagePrompt(stat, diff),
        env,
        { model: PERSONA_MODEL, settingSources: [], tools: [], mcpServers: {}, maxTurns: 1 },
        60_000
      )
      recordOneShot('git', r.messages)
      const text = cleanCommitMessage(r.text)
      return r.ok && text ? { ok: true, text } : { ok: false, error: r.error ?? 'Claude returned no message.' }
    } catch (e) {
      return { ok: false, error: e instanceof Error ? e.message : String(e) }
    }
  })
}
