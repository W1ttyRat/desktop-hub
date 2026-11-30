// Adds and removes the hub's own hook entries in the user-level Claude settings.json, leaving everything else alone.
// The file is backed up before the hub's entries go in, and is never touched when it cannot be parsed.
import { existsSync, mkdirSync, readFileSync, realpathSync, renameSync, rmSync, writeFileSync } from 'node:fs'
import { dirname } from 'node:path'
import { isDeepStrictEqual } from 'node:util'

/** The file name marks which hook handlers are the hub's. */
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

const isOurs = (handler: unknown): boolean =>
  isObj(handler) && Array.isArray(handler.args) && handler.args.some((a) => typeof a === 'string' && a.endsWith(HOOK_SCRIPT))

/** `settings` without the hub's handlers (the same object when it had none). Containers go only if that emptied them. */
export function withoutHubHooks(settings: Obj): Obj {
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
      if (!isObj(g) || !Array.isArray(g.hooks) || !g.hooks.some(isOurs)) return [g]
      touched = removed = true
      const others = g.hooks.filter((h) => !isOurs(h))
      return others.length ? [{ ...g, hooks: others }] : []
    })
    if (!touched || kept.length) hooks[event] = kept
  }
  if (!removed) return settings
  const out: Obj = { ...settings, hooks }
  if (!Object.keys(hooks).length) delete out.hooks
  return out
}

export function withHubHooks(settings: Obj, scriptPath: string): Obj {
  const clean = withoutHubHooks(settings)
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

export function installHooks(settingsPath: string, scriptPath: string): void {
  const text = readText(settingsPath)
  const current = parse(text ?? '')
  const next = withHubHooks(current, scriptPath)
  if (isDeepStrictEqual(current, next)) return
  if (withoutHubHooks(current) === current) {
    const backup = settingsPath + BACKUP_SUFFIX
    if (text === null) rmSync(backup, { force: true })
    else writeFileSync(backup, text, 'utf8')
  }
  write(settingsPath, format(next))
}

export function removeHooks(settingsPath: string): void {
  const text = readText(settingsPath)
  if (text === null) return
  const current = parse(text)
  const next = withoutHubHooks(current)
  if (next === current) return
  const backup = readText(settingsPath + BACKUP_SUFFIX)
  // Nothing else changed since the hooks went in: put the original file back, byte for byte.
  if (backup !== null && isDeepStrictEqual(parse(backup), next)) write(settingsPath, backup)
  else if (backup === null && !Object.keys(next).length) rmSync(settingsPath)
  else write(settingsPath, format(next))
}
