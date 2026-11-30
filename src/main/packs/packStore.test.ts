// Tests the pack store: install, remove, model files and the checks on folders and zips.
import { mkdir, mkdtemp, readdir, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import { strToU8, zipSync } from 'fflate'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { builtinManifest } from '@shared/packs/builtin'
import { referencedFiles } from '@shared/packs/manifest'
import { createPackStore, packZip, readPack, type PackStore } from './packStore'

const manifest = builtinManifest('volt')
const MOC = new Uint8Array([0x4d, 0x4f, 0x43, 0x33, 1])
const PNG = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 1])
const files = (): Record<string, Uint8Array> => Object.fromEntries(referencedFiles(manifest).map((f) => [f, f.endsWith('.moc3') ? MOC : PNG]))

let dir: string
let store: PackStore
beforeEach(async () => {
  dir = await mkdtemp(join(tmpdir(), 'hub-packs-'))
  store = createPackStore(join(dir, 'installed'), ['Shard', 'Volt', 'Nyx'])
})
afterEach(() => rm(dir, { recursive: true, force: true }))

async function zipFile(data: Uint8Array, name = 'pack.zip'): Promise<string> {
  const path = join(dir, name)
  await writeFile(path, data)
  return path
}

async function folder(content: Record<string, Uint8Array | string>): Promise<string> {
  const root = join(dir, 'source')
  for (const [name, data] of Object.entries(content)) {
    await mkdir(dirname(join(root, name)), { recursive: true })
    await writeFile(join(root, name), data)
  }
  return root
}

const problemsOf = async (path: string): Promise<string> => {
  try {
    await readPack(path)
    return ''
  } catch (e) {
    return (e as Error).message
  }
}

describe('pack store', () => {
  it('installs an exported zip under a new name and serves its models', async () => {
    const zip = await zipFile(packZip(manifest, files()))
    const pack = await store.install(zip, 'Spark')
    expect(pack.id).toBe('pack:spark')
    expect(pack.manifest.name).toBe('Spark')
    expect(pack.portrait).toMatch(/^data:image\/png;base64,/)
    const walk = manifest.models.walk!
    expect(Object.keys(await store.files(pack.id, 'walk')).sort()).toEqual([walk.moc, ...walk.textures].sort())
    expect((await store.list()).map((p) => p.id)).toEqual(['pack:spark'])
  })

  it('numbers a name in use, also a built-in one', async () => {
    const zip = await zipFile(packZip(manifest, files()))
    expect((await store.install(zip)).manifest.name).toBe('Volt 2')
    expect((await store.install(zip)).manifest.name).toBe('Volt 3')
    expect((await store.list()).map((p) => p.id)).toEqual(['pack:volt-2', 'pack:volt-3'])
  })

  it('removes a pack', async () => {
    const pack = await store.install(await zipFile(packZip(manifest, files())))
    await store.remove(pack.id)
    expect(await store.list()).toEqual([])
    await expect(store.remove('pack:../x' as `pack:${string}`)).rejects.toThrow('Unknown')
  })

  it('reads a folder, also zipped with the folder around it, and skips system files', async () => {
    const content = { ...files(), 'character.json': strToU8(JSON.stringify(manifest)), 'desktop.ini': strToU8('x') }
    expect(await problemsOf(await folder(content))).toBe('')
    const wrapped = Object.fromEntries(Object.entries(content).map(([k, v]) => [`volt/${k}`, v]))
    expect(await problemsOf(await zipFile(zipSync(wrapped)))).toBe('')
  })

  it('refuses code and installs nothing', async () => {
    const zip = await zipFile(packZip(manifest, { ...files(), 'run.js': strToU8('alert(1)') }))
    await expect(store.install(zip)).rejects.toThrow('"run.js" is not allowed')
    expect(await readdir(join(dir, 'installed')).catch(() => [])).toEqual([])
  })

  it('refuses paths that leave the pack', async () => {
    const zip = await zipFile(packZip(manifest, { ...files(), '../evil.png': PNG }))
    expect(await problemsOf(zip)).toContain('not a safe file name')
  })

  it('reads a zip with backslashes, as Windows PowerShell writes it, and still refuses leaving paths', async () => {
    const content = { ...files(), 'character.json': strToU8(JSON.stringify(manifest)) }
    const windows = Object.fromEntries(Object.entries(content).map(([k, v]) => [`volt/${k}`.replaceAll('/', '\\'), v]))
    const pack = await store.install(await zipFile(zipSync(windows)))
    expect(Object.keys(await store.files(pack.id, 'walk'))).toContain('walk/model.moc3')
    for (const evil of ['..\\evil.png', 'stand\\..\\..\\evil.png', '\\evil.png', 'C:\\evil.png']) {
      expect(await problemsOf(await zipFile(packZip(manifest, { ...files(), [evil]: PNG })))).toContain('not a safe file name')
    }
  })

  it('names missing and fake files', async () => {
    const missing = files()
    delete missing['walk/model.moc3']
    expect(await problemsOf(await zipFile(packZip(manifest, missing)))).toContain('"walk/model.moc3" is named')
    const fake = { ...files(), 'stand/texture_00.png': strToU8('nope') }
    expect(await problemsOf(await zipFile(packZip(manifest, fake), 'fake.zip'))).toContain('not a real .png')
  })

  it('explains a broken zip, a missing manifest and bad JSON', async () => {
    expect(await problemsOf(await zipFile(strToU8('not a zip'), 'a.zip'))).toContain('not a readable .zip')
    expect(await problemsOf(await zipFile(zipSync(files()), 'b.zip'))).toContain('character.json is missing')
    expect(await problemsOf(await zipFile(zipSync({ 'character.json': strToU8('{') }), 'c.zip'))).toContain('not valid JSON')
    expect(await problemsOf(join(dir, 'nothing'))).toContain('cannot be read')
  })
})
