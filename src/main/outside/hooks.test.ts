// Tests that the hook installer adds, backs up and removes only its own entry in a scratch settings.json.
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { backupPath, installHooks, removeHooks } from './hooks'

const SCRIPT = 'C:\\hub\\outside-hooks\\desktop-hub-hook.ps1'
const OTHER = 'C:\\hub-dev\\outside-hooks\\desktop-hub-hook.ps1'
const MOVED = 'D:\\moved\\desktop-hub-hook.ps1'
const theirs = { matcher: 'Bash', hooks: [{ type: 'command', command: 'echo mine' }] }

let dir: string
let file: string
const text = (): string => readFileSync(file, 'utf8')
const json = (): Record<string, any> => JSON.parse(text())
const installed = (): string[] =>
  json().hooks.PermissionRequest.map((g: { hooks: { args?: string[] }[] }) => g.hooks[0]?.args?.at(-1) ?? 'theirs')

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
    expect(readFileSync(backupPath(file, SCRIPT), 'utf8')).toBe(original)
    expect(json().model).toBe('opus')
    expect(json().hooks.PermissionRequest).toHaveLength(2)
    expect(json().hooks.PermissionRequest[0]).toEqual(theirs)
    removeHooks(file, SCRIPT)
    expect(text()).toBe(original)
  })

  it('installs once, and a second install keeps the first backup', () => {
    writeFileSync(file, '{"model":"opus"}')
    installHooks(file, SCRIPT)
    const first = text()
    installHooks(file, SCRIPT)
    expect(text()).toBe(first)
    installHooks(file, MOVED, [SCRIPT])
    expect(installed()).toEqual([MOVED])
    expect(existsSync(backupPath(file, SCRIPT))).toBe(false)
    expect(readFileSync(backupPath(file, MOVED), 'utf8')).toBe('{"model":"opus"}')
    // Only the new path is remembered after the move.
    removeHooks(file, MOVED, [MOVED])
    expect(text()).toBe('{"model":"opus"}')
  })

  it('keeps changes made while the hooks were on', () => {
    writeFileSync(file, '{"model":"opus"}')
    installHooks(file, SCRIPT)
    const edited = json()
    edited.model = 'sonnet'
    edited.hooks.PermissionRequest[0].hooks.push(theirs.hooks[0])
    edited.hooks.Stop = []
    writeFileSync(file, JSON.stringify(edited))
    removeHooks(file, SCRIPT)
    expect(json()).toEqual({ model: 'sonnet', hooks: { PermissionRequest: [{ hooks: theirs.hooks }], Stop: [] } })
  })

  it('removes a file it created', () => {
    installHooks(file, SCRIPT)
    expect(json().hooks.PermissionRequest).toHaveLength(1)
    removeHooks(file, SCRIPT)
    expect(existsSync(file)).toBe(false)
  })

  it('removes its backup together with the hooks', () => {
    writeFileSync(file, '{}')
    installHooks(file, SCRIPT)
    installHooks(file, MOVED, [SCRIPT])
    removeHooks(file, MOVED, [MOVED])
    expect(text()).toBe('{}')
  })

  it('leaves a file without its entry alone', () => {
    writeFileSync(file, '{ "hooks": {} }')
    removeHooks(file, SCRIPT)
    expect(text()).toBe('{ "hooks": {} }')
  })

  it("never replaces or removes another instance's entry", () => {
    installHooks(file, OTHER)
    const otherOnly = text()
    removeHooks(file, SCRIPT)
    expect(text()).toBe(otherOnly)
    installHooks(file, SCRIPT)
    expect(installed()).toEqual([OTHER, SCRIPT])
    const both = text()
    // Both are in place, so neither rewrites the file on its next start.
    installHooks(file, OTHER)
    installHooks(file, SCRIPT)
    expect(text()).toBe(both)
    removeHooks(file, SCRIPT)
    expect(text()).toBe(otherOnly)
    removeHooks(file, OTHER)
    expect(existsSync(file)).toBe(false)
  })

  it("keeps each instance's backup apart when removed in install order", () => {
    writeFileSync(file, '{"model":"opus"}')
    installHooks(file, SCRIPT)
    installHooks(file, OTHER)
    removeHooks(file, SCRIPT)
    expect(installed()).toEqual([OTHER])
    expect(json().model).toBe('opus')
    removeHooks(file, OTHER)
    expect(json()).toEqual({ model: 'opus' })
  })

  it('never touches a file it cannot understand', () => {
    for (const bad of ['{ "model": ', '[1]', '{"hooks": []}', '{"hooks": {"PermissionRequest": {}}}']) {
      writeFileSync(file, bad)
      expect(() => installHooks(file, SCRIPT)).toThrow(/left unchanged/)
      expect(text()).toBe(bad)
    }
  })
})
