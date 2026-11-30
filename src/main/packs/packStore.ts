// Installed character packs on disk: reads a folder or .zip, validates it, and keeps one folder per pack. No Electron.
import { lstat, mkdir, mkdtemp, readdir, readFile, rename, rm, stat, writeFile } from 'node:fs/promises'
import { dirname, join } from 'node:path'
import { strFromU8, strToU8, unzipSync, zipSync } from 'fflate'
import {
  fileProblem,
  freeName,
  isAllowedFile,
  isPackId,
  isSafePath,
  MANIFEST_NAME,
  MAX_FILE_BYTES,
  MAX_PACK_BYTES,
  MAX_PACK_ENTRIES,
  PackError,
  packSlug,
  parseManifest,
  referencedFiles,
  slugFor,
  type PackId,
  type PackInfo,
  type PackManifest,
  type PackPose
} from '@shared/packs/manifest'

/** One file of a pack being imported; read only after every entry passed the checks. */
interface Source {
  path: string
  size: number
}
interface PackSource {
  entries: Source[]
  read(paths: string[]): Promise<Map<string, Uint8Array>>
}

const fail = (...problems: string[]): never => {
  throw new PackError(problems)
}

/** Files the system adds by itself; they are skipped and never copied. */
const isClutter = (path: string): boolean => path.split('/').some((p) => (p.startsWith('.') && p !== '.' && p !== '..') || p === '__MACOSX' || /^(desktop\.ini|thumbs\.db)$/i.test(p))

function checkLimits(entries: Source[]): void {
  if (entries.length > MAX_PACK_ENTRIES) fail(`The pack has more than ${MAX_PACK_ENTRIES} files`)
  if (entries.reduce((n, e) => n + e.size, 0) > MAX_PACK_BYTES) fail(`The pack is larger than ${MAX_PACK_BYTES / 1024 / 1024} MB`)
  const big = entries.find((e) => e.size > MAX_FILE_BYTES)
  if (big) fail(`"${big.path}" is larger than ${MAX_FILE_BYTES / 1024 / 1024} MB`)
}

async function folderSource(root: string): Promise<PackSource> {
  const entries: Source[] = []
  const walk = async (dir: string, prefix: string): Promise<void> => {
    for (const name of await readdir(dir)) {
      const path = prefix + name
      if (isClutter(path)) continue
      const info = await lstat(join(dir, name))
      if (info.isSymbolicLink()) fail(`"${path}" is a link; packs hold plain files only`)
      if (info.isDirectory()) await walk(join(dir, name), `${path}/`)
      else entries.push({ path, size: info.size })
      if (entries.length > MAX_PACK_ENTRIES) checkLimits(entries)
    }
  }
  await walk(root, '')
  return {
    entries,
    read: async (paths) => new Map(await Promise.all(paths.map(async (p) => [p, new Uint8Array(await readFile(join(root, p)))] as const)))
  }
}

async function zipSource(file: string, size: number): Promise<PackSource> {
  if (size > MAX_PACK_BYTES) fail(`The zip is larger than ${MAX_PACK_BYTES / 1024 / 1024} MB`)
  const zip = new Uint8Array(await readFile(file))
  const entries: Source[] = []
  // Windows PowerShell 5.1 `Compress-Archive` separates folders with backslashes.
  const pathOf = (name: string): string => name.replace(/\\/g, '/')
  try {
    // Only lists the entries: nothing is unpacked.
    unzipSync(zip, {
      filter: (f) => {
        const path = pathOf(f.name)
        if (!path.endsWith('/') && !isClutter(path)) entries.push({ path, size: f.originalSize })
        return false
      }
    })
  } catch {
    fail('The file is not a readable .zip')
  }
  return {
    entries,
    read: async (paths) => {
      const wanted = new Set(paths)
      try {
        const unzipped = unzipSync(zip, { filter: (f) => wanted.has(pathOf(f.name)) })
        return new Map(Object.entries(unzipped).map(([name, data]) => [pathOf(name), data]))
      } catch {
        return fail('The .zip is damaged')
      }
    }
  }
}

/** Reads and validates the pack at `path` (a folder or a .zip). Returns its manifest and the files it uses. */
export async function readPack(path: string): Promise<{ raw: object; manifest: PackManifest; files: Map<string, Uint8Array> }> {
  const info = await stat(path).catch(() => fail('The folder or file cannot be read'))
  const source = info.isDirectory() ? await folderSource(path) : await zipSource(path, info.size)
  checkLimits(source.entries)
  const unsafe = source.entries.find((e) => !isSafePath(e.path))
  if (unsafe) fail(`"${unsafe.path}" is not a safe file name`)
  const code = source.entries.filter((e) => !isAllowedFile(e.path))
  if (code.length) fail(...code.slice(0, 5).map((e) => `"${e.path}" is not allowed: packs hold only .json, .moc3, .png, .txt and .md files`))

  // A zipped folder has everything under that one folder.
  const found = source.entries.filter((e) => e.path === MANIFEST_NAME || (e.path.split('/').length === 2 && e.path.endsWith(`/${MANIFEST_NAME}`)))
  const at = found.find((e) => e.path === MANIFEST_NAME) ?? (found.length === 1 ? found[0] : undefined)
  if (!at) fail(`${MANIFEST_NAME} is missing from the pack`)
  const prefix = (at as Source).path.slice(0, -MANIFEST_NAME.length)

  const manifestBytes = (await source.read([prefix + MANIFEST_NAME])).get(prefix + MANIFEST_NAME)
  let raw: unknown
  try {
    // Windows editors may add a byte order mark.
    raw = JSON.parse(strFromU8(manifestBytes as Uint8Array).replace(/^﻿/, ''))
  } catch {
    fail(`${MANIFEST_NAME} is not valid JSON`)
  }
  const manifest = parseManifest(raw)

  const names = referencedFiles(manifest)
  const present = new Set(source.entries.map((e) => e.path))
  const missing = names.filter((n) => !present.has(prefix + n))
  if (missing.length) fail(...missing.map((n) => `"${n}" is named in ${MANIFEST_NAME} but missing from the pack`))
  const read = await source.read(names.map((n) => prefix + n))
  const files = new Map(names.map((n) => [n, read.get(prefix + n) as Uint8Array]))
  const bad = [...files].flatMap(([n, data]) => fileProblem(n, data) ?? [])
  if (bad.length) fail(...bad)
  return { raw: raw as object, manifest, files }
}

/** A pack as zip bytes. */
export function packZip(manifest: PackManifest, files: Record<string, Uint8Array>): Uint8Array {
  return zipSync({ [MANIFEST_NAME]: strToU8(`${JSON.stringify(manifest, null, 2)}\n`), ...files })
}

export interface PackStore {
  list(): Promise<PackInfo[]>
  /** `reserved` are names already in use besides the installed packs'; a clash gets a number. */
  install(path: string, name?: string): Promise<PackInfo>
  remove(id: PackId): Promise<void>
  manifest(id: PackId): Promise<PackManifest>
  /** One pose's model files, by their path in the pack. */
  files(id: PackId, pose: PackPose): Promise<Record<string, Uint8Array>>
}

export function createPackStore(root: string, reserved: readonly string[] = []): PackStore {
  const dirOf = (id: PackId): string => {
    if (!isPackId(id)) fail('Unknown character pack')
    return join(root, packSlug(id))
  }

  const manifest = async (id: PackId): Promise<PackManifest> => parseManifest(JSON.parse(await readFile(join(dirOf(id), MANIFEST_NAME), 'utf8')))

  const info = async (id: PackId): Promise<PackInfo> => {
    const m = await manifest(id)
    const portrait = m.portrait ? await readFile(join(dirOf(id), m.portrait)).catch(() => null) : null
    return { id, manifest: m, portrait: portrait ? `data:image/png;base64,${portrait.toString('base64')}` : null }
  }

  const folders = async (): Promise<string[]> => (await readdir(root).catch(() => [])).filter((n) => !n.startsWith('.'))

  const list = async (): Promise<PackInfo[]> => {
    const all = await Promise.all(
      (await folders()).map((slug) =>
        info(`pack:${slug}`).catch((e: unknown) => {
          console.warn(`[packs] "${slug}" is skipped:`, e instanceof Error ? e.message : e)
          return null
        })
      )
    )
    return all.filter((p): p is PackInfo => p !== null).sort((a, b) => a.manifest.name.localeCompare(b.manifest.name))
  }

  return {
    list,
    manifest,
    async install(path, name) {
      const pack = await readPack(path)
      const taken = [...reserved, ...(await list()).map((p) => p.manifest.name)]
      // Checked again, so a typed name follows the same rules as the manifest's.
      const wanted = name?.trim() ? parseManifest({ ...pack.raw, name }).name : pack.manifest.name
      const final = freeName(wanted, taken)
      const slug = slugFor(final, await folders())
      await mkdir(root, { recursive: true })
      // Written aside first, so a failure never leaves half a pack.
      const tmp = await mkdtemp(join(root, '.new-'))
      try {
        for (const [file, data] of pack.files) {
          await mkdir(dirname(join(tmp, file)), { recursive: true })
          await writeFile(join(tmp, file), data)
        }
        await writeFile(join(tmp, MANIFEST_NAME), `${JSON.stringify({ ...pack.raw, name: final }, null, 2)}\n`)
        await rename(tmp, join(root, slug))
      } catch (e) {
        await rm(tmp, { recursive: true, force: true })
        throw e
      }
      return info(`pack:${slug}`)
    },
    async remove(id) {
      await rm(dirOf(id), { recursive: true, force: true })
    },
    async files(id, pose) {
      const model = (await manifest(id)).models[pose]
      if (!model) return fail(`The pack has no ${pose} model`)
      const names = [...new Set([model.moc, ...model.textures])]
      return Object.fromEntries(await Promise.all(names.map(async (n) => [n, new Uint8Array(await readFile(join(dirOf(id), n)))] as const)))
    }
  }
}
