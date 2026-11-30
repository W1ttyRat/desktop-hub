import { existsSync } from 'node:fs'
import { isAbsolute, resolve } from 'node:path'
import { BrowserWindow, ipcMain } from 'electron'
import * as pty from 'node-pty'
import { IPC } from '@shared/ipc'
import {
  appendReplay,
  SCRIPT_BOOTSTRAP,
  sanitizeCommands,
  scanDone,
  termId,
  type SavedCommand,
  type TermEvent,
  type TermOpenResult,
  type TermRun
} from '@shared/tools/terminal'
import { pathKey } from '../projects/scanner'
import { listKnownProjectPaths } from '../projects/service'
import { knownWorkDir } from '../git/workDir'
import { createCommandsStore } from '../store/commands'
import { tracker } from '../tasks/tasksIpc'

interface Entry {
  run: TermRun
  proc: pty.IPty
  replay: string
  /** Killed from the HUD on purpose: not a failure. */
  stopped?: boolean
  /** The shell process is still alive (a finished saved command leaves its shell open for typing). */
  alive: boolean
  /** Held-back partial done-marker between pty chunks. */
  carry: string
}

const entries = new Map<string, Entry>()
const SHELL = 'powershell.exe'

function broadcast(e: TermEvent): void {
  for (const w of BrowserWindow.getAllWindows()) if (!w.isDestroyed()) w.webContents.send(IPC.termEvent, e)
}

const str = (v: unknown, what: string): string => {
  if (typeof v !== 'string' || !v) throw new Error(`Invalid ${what}`)
  return v
}
const dim = (v: unknown, fallback: number): number =>
  typeof v === 'number' && Number.isFinite(v) ? Math.min(500, Math.max(2, Math.floor(v))) : fallback

async function knownProject(path: unknown): Promise<string> {
  const p = str(path, 'path')
  const known = (await listKnownProjectPaths()).find((k) => pathKey(k) === pathKey(p))
  if (!known) throw new Error('Unknown project')
  return known
}

function childEnv(): Record<string, string> {
  // Always derived from process.env (never a bare object); node-pty wants string values only.
  const env: Record<string, string> = {}
  for (const [k, v] of Object.entries(process.env)) if (typeof v === 'string') env[k] = v
  env.TERM = 'xterm-256color'
  return env
}

function spawnEntry(path: string, cmd: SavedCommand | null, cols: number, rows: number): Entry {
  const cwd = cmd?.cwd ? (isAbsolute(cmd.cwd) ? cmd.cwd : resolve(path, cmd.cwd)) : path
  if (!existsSync(cwd)) throw new Error(`Working directory not found: ${cwd}`)
  // Saved commands run in a shell that stays open (-NoExit); the command text goes via HUB_CMD, completion is a hidden marker.
  const args = cmd ? ['-NoLogo', '-NoExit', '-Command', SCRIPT_BOOTSTRAP] : ['-NoLogo']
  const env = childEnv()
  if (cmd) env.HUB_CMD = cmd.command
  const proc = pty.spawn(SHELL, args, { name: 'xterm-256color', cols, rows, cwd, env, useConpty: true })
  const id = termId(path, cmd?.id ?? null)
  const entry: Entry = {
    run: { id, path, commandId: cmd?.id ?? null, running: true, exitCode: null },
    proc,
    replay: '',
    alive: true,
    carry: ''
  }
  if (cmd) tracker.scriptState(entry.run, cmd.name)
  const finish = (exitCode: number): void => {
    if (!entry.run.running) return
    entry.run = { ...entry.run, running: false, exitCode }
    broadcast({ kind: 'state', run: entry.run })
    if (cmd) {
      if (entry.stopped) tracker.scriptStopped(id)
      else tracker.scriptState(entry.run, cmd.name)
    }
  }
  proc.onData((raw) => {
    let data = raw
    if (cmd) {
      const scan = scanDone(entry.carry, raw)
      entry.carry = scan.carry
      data = scan.text
      if (data) {
        entry.replay = appendReplay(entry.replay, data)
        broadcast({ kind: 'data', id, data })
      }
      if (scan.exitCode !== null) finish(scan.exitCode)
      return
    }
    entry.replay = appendReplay(entry.replay, data)
    broadcast({ kind: 'data', id, data })
  })
  proc.onExit(({ exitCode }) => {
    entry.alive = false
    finish(exitCode)
  })
  return entry
}

export function registerTerminalIpc(): void {
  const commands = createCommandsStore()

  ipcMain.handle(IPC.commandsGet, async (_e, path: unknown) => commands.get(await knownProject(path)))
  ipcMain.handle(IPC.commandsSet, async (_e, path: unknown, list: unknown) =>
    commands.set(await knownProject(path), sanitizeCommands(list))
  )

  /**
   * Opens (or re-attaches to) a pty. `commandId` null = the project's shell; otherwise runs that saved command.
   * The command text always comes from the store, never from the renderer.
   */
  ipcMain.handle(
    IPC.termOpen,
    async (_e, path: unknown, commandId: unknown, cols: unknown, rows: unknown): Promise<TermOpenResult> => {
      const cmdId = commandId === null || commandId === undefined ? null : str(commandId, 'command')
      // A session's shell may also run in its worktree; saved commands belong to the project only.
      const project = cmdId === null ? await knownWorkDir(path) : await knownProject(path)
      const id = termId(project, cmdId)
      const existing = entries.get(id)
      if (existing?.run.running) return { run: existing.run, replay: existing.replay }
      if (existing?.alive) {
        // Finished command whose shell is still open: close it before re-running.
        existing.alive = false
        try {
          existing.proc.kill()
        } catch {
          /* already gone */
        }
      }
      const cmd = cmdId === null ? null : (commands.get(project).find((c) => c.id === cmdId) ?? null)
      if (cmdId !== null && !cmd) throw new Error('Unknown saved command')
      const entry = spawnEntry(project, cmd, dim(cols, 80), dim(rows, 24))
      entries.set(id, entry)
      broadcast({ kind: 'state', run: entry.run })
      return { run: entry.run, replay: '' }
    }
  )
  /** Last output of a run (running or exited) without starting anything. */
  ipcMain.handle(IPC.termPeek, (_e, id: unknown): TermOpenResult | null => {
    const e = entries.get(str(id, 'id'))
    return e ? { run: e.run, replay: e.replay } : null
  })
  ipcMain.handle(IPC.termRuns, (): TermRun[] => [...entries.values()].map((e) => e.run))
  ipcMain.on(IPC.termWrite, (_e, id: unknown, data: unknown) => {
    const en = typeof id === 'string' ? entries.get(id) : undefined
    if (en?.alive && typeof data === 'string') en.proc.write(data)
  })
  ipcMain.on(IPC.termResize, (_e, id: unknown, cols: unknown, rows: unknown) => {
    const en = typeof id === 'string' ? entries.get(id) : undefined
    if (en?.alive) {
      try {
        en.proc.resize(dim(cols, 80), dim(rows, 24))
      } catch {
        /* pty already gone */
      }
    }
  })
  ipcMain.handle(IPC.termKill, (_e, id: unknown) => {
    const en = entries.get(str(id, 'id'))
    if (en?.run.running) {
      en.stopped = true
      en.proc.kill()
    }
  })
}

/** Ends every shell in `path` (Windows cannot delete a folder a process is working in). */
export function killTerminalsIn(path: string): void {
  for (const [id, e] of entries) {
    if (pathKey(e.run.path) !== pathKey(path)) continue
    if (e.alive) e.proc.kill()
    entries.delete(id)
  }
}

export function shutdownTerminals(): void {
  for (const e of entries.values()) {
    try {
      if (e.alive) e.proc.kill()
    } catch {
      /* ignore */
    }
  }
  entries.clear()
}
