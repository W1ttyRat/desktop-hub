// Where a Live2D model's files come from: the app's own bundle, or an installed pack's bytes as blob URLs.
import { isPackId, type PackPose } from '@shared/packs/manifest'
import type { Live2dModelId } from '@shared/mascot/live2d'
import { packById } from '../packs'

const files = import.meta.glob('../../../../../resources/live2d/*/*.{moc3,png,json}', { query: '?url', import: 'default' }) as Record<string, () => Promise<string>>

async function urlOf(end: string): Promise<string> {
  const key = Object.keys(files).find((k) => k.endsWith(end))
  if (!key) throw new Error(`missing ${end}`)
  return new URL(await files[key](), document.baseURI).href
}

export interface ModelSource {
  moc: string
  textures: string[]
  /** Physics file of a built-in model that has one (Volt). */
  physics?: string
  /** Frees the URLs once the model has loaded. */
  release(): void
}

async function builtinSource(id: Live2dModelId): Promise<ModelSource> {
  const [moc, texture] = await Promise.all([urlOf(`/live2d/${id}/${id}.moc3`), urlOf(`/live2d/${id}/texture_00.png`)])
  const physics = Object.keys(files).some((k) => k.endsWith(`/live2d/${id}/${id}.physics3.json`)) ? await urlOf(`/live2d/${id}/${id}.physics3.json`) : undefined
  return { moc, textures: [texture], physics, release: () => {} }
}

/** A pack's model ids are `pack:<slug>` (standing) and `pack:<slug>#walk` / `#sit`. */
export async function modelSource(id: Live2dModelId): Promise<ModelSource> {
  const [char, suffix = 'stand'] = id.split('#')
  if (!isPackId(char)) return builtinSource(id)
  const pose = suffix as PackPose
  const model = packById(char)?.manifest.models[pose]
  if (!model) throw new Error(`no ${pose} model in ${char}`)
  const bytes = await window.hub.packs.files(char, pose)
  const made: string[] = []
  const blobUrl = (path: string, type: string): string => {
    const data = bytes[path]
    if (!data) throw new Error(`missing ${path} in ${char}`)
    const url = URL.createObjectURL(new Blob([new Uint8Array(data)], { type }))
    made.push(url)
    return url
  }
  return {
    moc: blobUrl(model.moc, 'application/octet-stream'),
    textures: model.textures.map((t) => blobUrl(t, 'image/png')),
    release: () => made.forEach((u) => URL.revokeObjectURL(u))
  }
}
