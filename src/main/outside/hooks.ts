// Adds and removes this hub instance's own hook entries in the user-level Claude settings.json, leaving everything else alone.
// The file is backed up before the hub's entries go in, and is never touched when it cannot be parsed.
import { createHash } from 'node:crypto'
import { existsSync, mkdirSync, readFileSync, realpathSync, renameSync, rmSync, writeFileSync } from 'node:fs'
import { dirname, win32 } from 'node:path'
import { isDeepStrictEqual } from 'node:util'

export const HOOK_SCRIPT = 'desktop-hub-hook.ps1'
export const HOOK_EVENTS = ['PermissionRequest'] as const
export const BACKUP_SUFFIX = '.desktop-hub-backup'
/** Set in the environment of the hub's own sessions, whose permissions it already sees. */
export const OWN_SESSION_ENV = 'DESKTOP_HUB_SESSION'

type Obj = Record<string, unknown>
const isObj = (v: unknown): v is Obj => typeof v === 'object' && v !== null && !Array.isArray(v)

/** Sends the hook's stdin to the hub's named pipe. Prints nothing and always succeeds, so Claude is never affected. */
export function hookScript(pipeName: string): string {
  return [
    '# Desktop Hub: forwards a Claude Code hook event to the running hub. Does nothing when the hub is closed.',
    `if ($env:${OWN_SESSION_ENV}) { exit 0 }`,
    'try {',
    '  $buffer = New-Object System.IO.MemoryStream',
    '  [Console]::OpenStandardInput().CopyTo($buffer)',
    `  $pipe = New-Object System.IO.Pipes.NamedPipeClientStream('.', '${pipeName}', [System.IO.Pipes.PipeDirection]::Out)`,
    '  $pipe.Connect(500)',
    '  $bytes = $buffer.ToArray()',
    '  $pipe.Write($bytes, 0, $bytes.Length)',
    '  $pipe.Dispose()',
    '} catch { }',
    'exit 0',
    ''
  ].join('\r\n')
}

const hookGroup = (scriptPath: string): Obj => ({
  hooks: [
    {
      type: 'command',
      command: 'powershell.exe',
      // Exec form (args): no shell, so the path needs no quoting.
      args: ['-NoProfile', '-NonInteractive', '-ExecutionPolicy', 'Bypass', '-File', scriptPath],
      timeout: 5
    }
  ]
})

const pathId = (path: string): string => win32.normalize(path).toLowerCase()

/**
 * A handler is this instance's when it runs one of `scripts` (full paths: the current one and any used before). Other
 * instances, such as a dev and an installed hub, use the same file name in their own folders.
 */
const isOurs = (handler: unknown, scripts: string[]): boolean =>
  isObj(handler) &&
  Array.isArray(handler.args) &&
  handler.args.some((a) => typeof a === 'string' && scripts.some((s) => pathId(s) === pathId(a)))

/** One backup per instance, so one never overwrites or deletes another's. */
export const backupPath = (settingsPath: string, scriptPath: string): string =>
  `${settingsPath}${BACKUP_SUFFIX}-${createHash('sha1').update(pathId(scriptPath)).digest('hex').slice(0, 8)}`

/** `settings` without the handlers running `scripts` (the same object when it had none). Containers go only if that emptied them. */
export function withoutHubHooks(settings: Obj, scripts: string[]): Obj {
  if (!isObj(settings.hooks)) return settings
  let removed = false
  const hooks: Obj = {}
  for (const [event, groups] of Object.entries(settings.hooks)) {
    if (!Array.isArray(groups)) {
      hooks[event] = groups
      continue
    }
    let touched = false
    const kept = groups.flatMap((g: unknown) => {
      if (!isObj(g) || !Array.isArray(g.hooks) || !g.hooks.some((h) => isOurs(h, scripts))) return [g]
      touched = removed = true
      const others = g.hooks.filter((h) => !isOurs(h, scripts))
      return others.length ? [{ ...g, hooks: others }] : []
    })
    if (!touched || kept.length) hooks[event] = kept
  }
  if (!removed) return settings
  const out: Obj = { ...settings, hooks }
  if (!Object.keys(hooks).length) delete out.hooks
  return out
}

export function withHubHooks(settings: Obj, scriptPath: string, oldPaths: string[] = []): Obj {
  const clean = withoutHubHooks(settings, [scriptPath, ...oldPaths])
  const current = clean.hooks ?? {}
  if (!isObj(current)) throw new Error('"hooks" in settings.json is not an object, so it was left unchanged')
  const hooks: Obj = { ...current }
  for (const event of HOOK_EVENTS) {
    const groups = hooks[event] ?? []
    if (!Array.isArray(groups)) throw new Error(`"hooks.${event}" in settings.json is not a list, so it was left unchanged`)
    hooks[event] = [...groups, hookGroup(scriptPath)]
  }
  return { ...clean, hooks }
}

/** Exactly this entry once per event, and no other of this instance's. Its place among other entries does not matter. */
function isInstalled(settings: Obj, scriptPath: string, scripts: string[]): boolean {
  const hooks = isObj(settings.hooks) ? settings.hooks : {}
  const own = Object.values(hooks)
    .flatMap((groups): unknown[] => (Array.isArray(groups) ? groups : []))
    .flatMap((g): unknown[] => (isObj(g) && Array.isArray(g.hooks) ? g.hooks : []))
    .filter((h) => isOurs(h, scripts))
  return (
    own.length === HOOK_EVENTS.length &&
    HOOK_EVENTS.every((event) => {
      const groups = hooks[event]
      return Array.isArray(groups) && groups.some((g) => isDeepStrictEqual(g, hookGroup(scriptPath)))
    })
  )
}

const parse = (text: string): Obj => {
  const body = text.replace(/^﻿/, '').trim()
  if (!body) return {}
  let v: unknown
  try {
    v = JSON.parse(body)
  } catch {
    throw new Error('settings.json is not valid JSON, so it was left unchanged')
  }
  if (!isObj(v)) throw new Error('settings.json does not hold an object, so it was left unchanged')
  return v
}

const readText = (path: string): string | null => (existsSync(path) ? readFileSync(path, 'utf8') : null)

/** Replace in one step, so a crash never leaves half a file. A linked file keeps its link. */
function write(path: string, text: string): void {
  mkdirSync(dirname(path), { recursive: true })
  const target = existsSync(path) ? realpathSync(path) : path
  const temp = `${target}.desktop-hub-tmp`
  writeFileSync(temp, text, 'utf8')
  renameSync(temp, target)
}

const format = (v: Obj): string => `${JSON.stringify(v, null, 2)}\n`

export function installHooks(settingsPath: string, scriptPath: string, oldPaths: string[] = []): void {
  const scripts = [scriptPath, ...oldPaths]
  const text = readText(settingsPath)
  const current = parse(text ?? '')
  const hasOwn = withoutHubHooks(current, scripts) !== current
  // After a move the backup takes the new path's name, as only that path is remembered from now on.
  const backup = backupPath(settingsPath, scriptPath)
  const old = oldPaths.map((s) => backupPath(settingsPath, s)).find((b) => b !== backup && existsSync(b))
  if (hasOwn && old && !existsSync(backup)) renameSync(old, backup)
  // Rewriting would move the entry behind another instance's, so the two would take turns changing the file.
  if (isInstalled(current, scriptPath, scripts)) return
  const next = withHubHooks(current, scriptPath, oldPaths)
  if (!hasOwn) {
    for (const s of scripts) rmSync(backupPath(settingsPath, s), { force: true })
    if (text !== null) writeFileSync(backup, text, 'utf8')
  }
  write(settingsPath, format(next))
}

export function removeHooks(settingsPath: string, scriptPath: string, oldPaths: string[] = []): void {
  const scripts = [scriptPath, ...oldPaths]
  const text = readText(settingsPath)
  if (text === null) return
  const current = parse(text)
  const next = withoutHubHooks(current, scripts)
  if (next === current) return
  // After a move the backup is still named after the old path.
  const backup = scripts.map((s) => readText(backupPath(settingsPath, s))).find((b) => b !== null) ?? null
  // Nothing else changed since the hooks went in: put the original file back, byte for byte.
  if (backup !== null && isDeepStrictEqual(parse(backup), next)) write(settingsPath, backup)
  else if (backup === null && !Object.keys(next).length) rmSync(settingsPath)
  else write(settingsPath, format(next))
}
