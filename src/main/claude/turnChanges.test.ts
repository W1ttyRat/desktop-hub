import { mkdtempSync, readFileSync, rmSync, writeFileSync, existsSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { toolPath, TurnChanges } from './turnChanges'

let dir: string
beforeEach(() => {
  dir = mkdtempSync(join(tmpdir(), 'turnchanges-'))
})
afterEach(() => rmSync(dir, { recursive: true, force: true }))

const edit = (t: TurnChanges, name: string, file: string, change: () => void): void => {
  t.capture(name, { file_path: file })
  change()
}

describe('TurnChanges', () => {
  it('lists two changed files with counts and diffs, and skips unchanged ones', () => {
    writeFileSync(join(dir, 'a.txt'), 'one\ntwo\nthree\n')
    writeFileSync(join(dir, 'same.txt'), 'x\n')
    const t = new TurnChanges(dir)
    edit(t, 'Edit', 'a.txt', () => writeFileSync(join(dir, 'a.txt'), 'one\n2\nthree\nfour\n'))
    edit(t, 'Write', 'b.txt', () => writeFileSync(join(dir, 'b.txt'), 'new\n'))
    edit(t, 'Edit', 'same.txt', () => writeFileSync(join(dir, 'same.txt'), 'x\n'))
    const r = t.finish()!
    expect(r.files.map((f) => [f.path, f.status, f.added, f.removed])).toEqual([
      ['a.txt', 'modified', 2, 1],
      ['b.txt', 'added', 1, 0]
    ])
    expect(r.files[0]!.diff).toContain('-two')
    expect(r.files[0]!.diff).toContain('+2')
    expect(t.finish()).toBeNull()
  })

  it('keeps the first snapshot when a file is edited twice', () => {
    writeFileSync(join(dir, 'a.txt'), 'a\n')
    const t = new TurnChanges(dir)
    edit(t, 'Edit', 'a.txt', () => writeFileSync(join(dir, 'a.txt'), 'b\n'))
    edit(t, 'Edit', 'a.txt', () => writeFileSync(join(dir, 'a.txt'), 'c\n'))
    const r = t.finish()!
    expect(r.files[0]).toMatchObject({ added: 1, removed: 1 })
    t.revert(r.id, 'a.txt')
    expect(readFileSync(join(dir, 'a.txt'), 'utf8')).toBe('a\n')
  })

  it('reverts one file and deletes a file the turn created', () => {
    writeFileSync(join(dir, 'a.txt'), 'a\r\nb\r\n')
    const t = new TurnChanges(dir)
    edit(t, 'Edit', 'a.txt', () => writeFileSync(join(dir, 'a.txt'), 'x\r\nb\r\n'))
    edit(t, 'Write', 'new.txt', () => writeFileSync(join(dir, 'new.txt'), 'n'))
    const r = t.finish()!
    t.revert(r.id, 'a.txt')
    expect(readFileSync(join(dir, 'a.txt'), 'utf8')).toBe('a\r\nb\r\n')
    expect(existsSync(join(dir, 'new.txt'))).toBe(true)
    t.revert(r.id, 'new.txt')
    expect(existsSync(join(dir, 'new.txt'))).toBe(false)
  })

  it('refuses to revert over edits made after the turn', () => {
    writeFileSync(join(dir, 'a.txt'), 'a\n')
    const t = new TurnChanges(dir)
    edit(t, 'Edit', 'a.txt', () => writeFileSync(join(dir, 'a.txt'), 'b\n'))
    const r = t.finish()!
    writeFileSync(join(dir, 'a.txt'), 'mine\n')
    expect(() => t.revert(r.id, 'a.txt')).toThrow(/changed since/)
    expect(readFileSync(join(dir, 'a.txt'), 'utf8')).toBe('mine\n')
  })

  it('shows binary files without a diff', () => {
    writeFileSync(join(dir, 'p.bin'), Buffer.from([0, 1, 2]))
    const t = new TurnChanges(dir)
    edit(t, 'Write', 'p.bin', () => writeFileSync(join(dir, 'p.bin'), Buffer.from([0, 9])))
    expect(t.finish()!.files[0]).toMatchObject({ note: 'Binary file.', diff: '', revertable: true })
  })

  it('ignores other tools and unknown ids', () => {
    expect(toolPath('Read', { file_path: 'a' }, dir)).toBeNull()
    expect(toolPath('Edit', { file_path: 'a' }, dir)).toBe(join(dir, 'a'))
    expect(() => new TurnChanges(dir).revert('c9', 'a.txt')).toThrow(/no longer available/)
  })
})
