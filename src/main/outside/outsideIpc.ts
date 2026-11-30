// Wires Claude sessions outside the hub (phase 70): the log watcher, the optional hooks and their settings.
import { createHash } from 'node:crypto'
import { mkdirSync, writeFileSync } from 'node:fs'
import type { Server } from 'node:net'
import { homedir } from 'node:os'
import { dirname, join } from 'node:path'
import { app, ipcMain } from 'electron'
import { IPC } from '@shared/ipc'
import { requireWatch, sanitizeOutside, type OutsideSettings, type OutsideState } from '@shared/notifications/outside'
import { settings } from '../store/settings'
import { tracker } from '../tasks/tasksIpc'
import { listenForHooks } from './hookPipe'
import { HOOK_SCRIPT, hookScript, installHooks, removeHooks } from './hooks'
import { hubSessions } from './hubSessions'
import { OutsideSessions } from './outsideSessions'
import { LogWatcher } from './watcher'

const POLL_MS = 2000

const claudeDir = (): string => process.env.CLAUDE_CONFIG_DIR || join(homedir(), '.claude')

/** Dev runs can point the hooks at a scratch file, so testing never touches the real settings. */
const settingsPath = (): string =>
  (!app.isPackaged && process.env.HUB_CLAUDE_SETTINGS) || join(claudeDir(), 'settings.json')

/** One pipe per userData folder, so a second (dev) instance does not take over the first one's events. */
const pipeName = (): string =>
  `desktop-hub-hooks-${createHash('sha1').update(app.getPath('userData').toLowerCase()).digest('hex').slice(0, 10)}`

const scriptPath = (): string => join(app.getPath('userData'), 'outside-hooks', HOOK_SCRIPT)

let sessions: OutsideSessions | null = null
let watcher: LogWatcher | null = null
let pipe: Server | null = null
let timer: NodeJS.Timeout | null = null
let hookError: string | undefined

const stored = (): OutsideSettings => sanitizeOutside(settings().get('outside'))
const state = (): OutsideState => ({ ...stored(), settingsPath: settingsPath(), ...(hookError ? { error: hookError } : {}) })
const message = (e: unknown): string => (e instanceof Error ? e.message : String(e))

function setWatching(on: boolean): void {
  if (on === !!watcher) return
  if (on) {
    watcher = new LogWatcher(join(claudeDir(), 'projects'), (r) => sessions?.onRecord(r))
    watcher.start()
  } else {
    watcher?.stop()
    watcher = null
  }
}

function setPipe(on: boolean): void {
  if (on === !!pipe) return
  if (on) pipe = listenForHooks(`\\\\.\\pipe\\${pipeName()}`, (h) => sessions?.onPermissionHook(h))
  else {
    pipe?.close()
    pipe = null
  }
}

function addHooks(): void {
  const script = scriptPath()
  mkdirSync(dirname(script), { recursive: true })
  writeFileSync(script, hookScript(pipeName()), 'utf8')
  installHooks(settingsPath(), script, previousScripts())
  settings().set('outsideHookScript', script)
}

/** Where this instance's script was when its hook was last installed, in case userData has moved since. */
function previousScripts(): string[] {
  const last = settings().get('outsideHookScript')
  return last ? [last] : []
}

const dropHooks = (): void => removeHooks(settingsPath(), scriptPath(), previousScripts())

/** Save and apply. A failed hook change keeps the old hook setting and reports why. */
function apply(wanted: OutsideSettings): void {
  const next = requireWatch(wanted)
  const before = stored()
  let hooks = next.hooks
  hookError = undefined
  if (next.hooks !== before.hooks) {
    try {
      if (next.hooks) addHooks()
      else dropHooks()
    } catch (e) {
      hookError = message(e)
      hooks = before.hooks
    }
  }
  settings().set('outside', { watch: next.watch, hooks })
  // Turning a source off drops what is listed; whatever the other one still sees comes back with its next signal.
  if ((before.watch && !next.watch) || (before.hooks && !hooks)) sessions?.clear()
  setWatching(next.watch)
  setPipe(next.watch && hooks) // off also when removing the hook failed
}

export function startOutside(): void {
  sessions = new OutsideSessions(tracker, (id, entrypoint, cwd) => hubSessions.owns(id, entrypoint, cwd))
  const s = stored()
  if (s.hooks) {
    try {
      if (s.watch) addHooks() // keeps the script current; the settings file only changes if the entry is missing
      else {
        dropHooks() // saved before hooks needed watching
        settings().set('outside', requireWatch(s))
      }
    } catch (e) {
      hookError = message(e)
    }
  }
  setWatching(s.watch)
  setPipe(requireWatch(s).hooks)
  timer = setInterval(() => {
    watcher?.poll()
    sessions?.sweep()
  }, POLL_MS)
  ipcMain.handle(IPC.outsideGet, (): OutsideState => state())
  ipcMain.handle(IPC.outsideSet, (_e, next: unknown): OutsideState => {
    apply(sanitizeOutside(next))
    return state()
  })
}

/** App quit. The hooks stay installed; their script does nothing while the hub is closed. */
export function stopOutside(): void {
  if (timer) clearInterval(timer)
  timer = null
  setWatching(false)
  setPipe(false)
}
