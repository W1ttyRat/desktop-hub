import { mkdirSync, mkdtempSync, rmSync, symlinkSync, writeFileSync } from 'node:fs'
import { readdir, stat } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { listTopLevelDirs, pathKey, scanFolders, toProjects, type ScanFs } from './scanner'

let root: string
let docs: string
let calls: string[]

/** Real fs that records every directory it lists. */
const recordingFs: ScanFs = {
  readdir: (p, o) => {
    calls.push(pathKey(p))
    return readdir(p, o)
  },
  stat: (p) => stat(p)
}

beforeEach(() => {
  root = mkdtempSync(join(tmpdir(), 'hub-scan-'))
  docs = join(root, 'Documents')
  mkdirSync(join(docs, 'alpha', 'node_modules', 'dep', 'deeper'), { recursive: true })
  mkdirSync(join(docs, 'beta', 'src'), { recursive: true })
  mkdirSync(join(docs, 'node_modules', 'x'), { recursive: true })
  mkdirSync(join(docs, '.hidden'), { recursive: true })
  writeFileSync(join(docs, 'notes.txt'), 'not a folder')
  calls = []
})

afterEach(() => rmSync(root, { recursive: true, force: true }))

describe('listTopLevelDirs', () => {
  it('lists only top-level folders and never descends into them', async () => {
    const dirs = await listTopLevelDirs(docs, recordingFs)
    expect(dirs.map((d) => d.slice(docs.length + 1)).sort()).toEqual(['alpha', 'beta'])
    expect(calls).toEqual([pathKey(docs)])
    expect(calls.some((c) => c.includes('node_modules'))).toBe(false)
  })

  it('returns [] for an unreadable root instead of throwing', async () => {
    expect(await listTopLevelDirs(join(root, 'nope'), recordingFs)).toEqual([])
  })

  it('includes a junction to a listable folder but not one to a missing target', async () => {
    const target = join(root, 'elsewhere')
    mkdirSync(target)
    symlinkSync(target, join(docs, 'linked'), 'junction')
    symlinkSync(join(root, 'gone'), join(docs, 'dangling'), 'junction')
    const names = (await listTopLevelDirs(docs)).map((d) => d.slice(docs.length + 1)).sort()
    expect(names).toEqual(['alpha', 'beta', 'linked'])
  })
})

describe('scanFolders', () => {
  it('adds manual folders, flags missing ones, and dedupes ones already in Documents', async () => {
    const manual = join(root, 'work', 'gamma')
    mkdirSync(manual, { recursive: true })
    const missing = join(root, 'deleted-project')
    const dupe = process.platform === 'win32' ? join(docs, 'ALPHA') : join(docs, 'alpha')

    const out = await scanFolders({ documentsDirs: [docs], manualDirs: [manual, missing, dupe] }, recordingFs)

    expect(out.filter((f) => f.source === 'documents').map((f) => f.name).sort()).toEqual(['alpha', 'beta'])
    expect(out.filter((f) => f.source === 'manual')).toEqual([
      { path: manual, name: 'gamma', source: 'manual', missing: false },
      { path: missing, name: 'deleted-project', source: 'manual', missing: true }
    ])
    // Manual folders are stat'ed, never listed.
    expect(calls).toEqual([pathKey(docs)])
  })

  it('works when Documents itself is missing', async () => {
    const manual = join(root, 'solo')
    mkdirSync(manual)
    const out = await scanFolders({ documentsDirs: [join(root, 'no-docs')], manualDirs: [manual] })
    expect(out.map((f) => f.name)).toEqual(['solo'])
  })
})

describe('multiple Documents roots', () => {
  it('merges roots, lists a repeated root once, and keeps a missing root harmless', async () => {
    const second = join(root, 'OneDrive', 'Documents')
    mkdirSync(join(second, 'gamma'), { recursive: true })
    const out = await scanFolders(
      { documentsDirs: [docs, second, docs, join(root, 'absent')], manualDirs: [] },
      recordingFs
    )
    expect(out.map((f) => f.name).sort()).toEqual(['alpha', 'beta', 'gamma'])
    expect(calls).toEqual([pathKey(docs), pathKey(second), pathKey(join(root, 'absent'))])
  })
})

describe('toProjects', () => {
  it('applies pin/hide prefs and sorts pinned first, then by name', () => {
    const f = (name: string): { path: string; name: string; source: 'documents'; missing: boolean } => ({
      path: join(docs, name),
      name,
      source: 'documents',
      missing: false
    })
    const out = toProjects([f('beta'), f('Alpha'), f('zeta')], {
      pinned: [join(docs, 'zeta')],
      hidden: [join(docs, 'beta')]
    })
    expect(out.map((p) => [p.name, p.pinned, p.hidden])).toEqual([
      ['zeta', true, false],
      ['Alpha', false, false],
      ['beta', false, true]
    ])
  })
})
