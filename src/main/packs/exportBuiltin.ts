// Writes a built-in character as a pack zip: the same models the app draws, with a portrait for the picker.
import { readFile, writeFile } from 'node:fs/promises'
import { nativeImage } from 'electron'
import type { BuiltinLive2d } from '@shared/mascot/live2d'
import { builtinManifest } from '@shared/packs/builtin'
import { referencedFiles } from '@shared/packs/manifest'
import baked from '../../../resources/mascot/baked.json'
import { packZip } from './packStore'

const models = import.meta.glob('../../../resources/live2d/*/*.{moc3,png}', { query: '?asset', import: 'default', eager: true }) as Record<string, string>
const portraits = import.meta.glob('../../../resources/mascot/illustrated{,-volt,-nyx}/idle.png', { query: '?asset', import: 'default', eager: true }) as Record<string, string>

function assetFor(assets: Record<string, string>, end: string): string {
  const key = Object.keys(assets).find((k) => k.endsWith(end))
  if (!key) throw new Error(`missing ${end}`)
  return assets[key]
}

/** The first frame of the character's idle strip. */
function portrait(char: BuiltinLive2d): Uint8Array {
  const strip = nativeImage.createFromPath(assetFor(portraits, `/${char === 'shard' ? 'illustrated' : `illustrated-${char}`}/idle.png`))
  const { width, height } = strip.getSize()
  return strip.crop({ x: 0, y: 0, width: Math.floor(width / baked.chars[char].clips.idle), height }).toPNG()
}

export async function exportBuiltin(char: BuiltinLive2d, to: string): Promise<void> {
  const manifest = builtinManifest(char)
  const files: Record<string, Uint8Array> = {}
  for (const path of referencedFiles(manifest)) {
    if (path === manifest.portrait) {
      files[path] = portrait(char)
      continue
    }
    // `walk/model.moc3` is `resources/live2d/volt-walk/volt-walk.moc3` here.
    const [pose, name] = path.split('/')
    const id = pose === 'stand' ? char : `${char}-${pose}`
    files[path] = new Uint8Array(await readFile(assetFor(models, `/live2d/${id}/${name === 'model.moc3' ? `${id}.moc3` : name}`)))
  }
  await writeFile(to, packZip(manifest, files))
}
