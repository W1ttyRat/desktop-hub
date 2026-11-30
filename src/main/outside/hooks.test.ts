import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { BACKUP_SUFFIX, installHooks, removeHooks } from './hooks'

const SCRIPT = 'C:\\hub\\outside-hooks\\desktop-hub-hook.ps1'
const theirs = { matcher: 'Bash', hooks: [{ type: 'command', command: 'echo mine' }] }

let dir: string
let file: string
const text = (): string => readFileSync(file, 'utf8')
const json = (): Record<string, any> => JSON.parse(text())

beforeEach(() => {
  dir = mkdtempSync(join(tmpdir(), 'hub-hooks-'))
  file = join(dir, 'settings.json')
})
afterEach(() => rmSync(dir, { recursive: true, force: true }))

describe('hook installer', () => {
  it('adds its entry next to others, backs the file up and restores it byte for byte', () => {
    const original = `{\r\n    "model": "opus",\r\n    "hooks": { "PermissionRequest": [${JSON.stringify(theirs)}] }\r\n}`
    writeFileSync(file, original)
    installHooks(file, SCRIPT)
    expect(readFileSync(file + BACKUP_SUFFIX, 'utf8')).toBe(original)
    expect(json().model).toBe('opus')
    expect(json().hooks.PermissionRequest).toHaveLength(2)
    expect(json().hooks.PermissionRequest[0]).toEqual(theirs)
    removeHooks(file)
    expect(text()).toBe(original)
  })

  it('installs once, and a second install keeps the first backup', () => {
    writeFileSync(file, '{"model":"opus"}')
    installHooks(file, SCRIPT)
    const installed = text()
    installHooks(file, SCRIPT)
    expect(text()).toBe(installed)
    installHooks(file, 'D:\\moved\\desktop-hub-hook.ps1')
    expect(json().hooks.PermissionRequest).toHaveLength(1)
    expect(readFileSync(file + BACKUP_SUFFIX, 'utf8')).toBe('{"model":"opus"}')
  })

  it('keeps changes made while the hooks were on', () => {
    writeFileSync(file, '{"model":"opus"}')
    installHooks(file, SCRIPT)
    const edited = json()
    edited.model = 'sonnet'
    edited.hooks.PermissionRequest[0].hooks.push(theirs.hooks[0])
    edited.hooks.Stop = []
    writeFileSync(file, JSON.stringify(edited))
    removeHooks(file)
    expect(json()).toEqual({ model: 'sonnet', hooks: { PermissionRequest: [{ hooks: theirs.hooks }], Stop: [] } })
  })

  it('removes a file it created', () => {
    installHooks(file, SCRIPT)
    expect(json().hooks.PermissionRequest).toHaveLength(1)
    removeHooks(file)
    expect(existsSync(file)).toBe(false)
  })

  it('leaves a file without its entry alone', () => {
    writeFileSync(file, '{ "hooks": {} }')
    removeHooks(file)
    expect(text()).toBe('{ "hooks": {} }')
  })

  it('never touches a file it cannot understand', () => {
    for (const bad of ['{ "model": ', '[1]', '{"hooks": []}', '{"hooks": {"PermissionRequest": {}}}']) {
      writeFileSync(file, bad)
      expect(() => installHooks(file, SCRIPT)).toThrow(/left unchanged/)
      expect(text()).toBe(bad)
    }
  })
})
