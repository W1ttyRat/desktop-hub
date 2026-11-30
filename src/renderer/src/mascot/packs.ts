// Installed character packs in this window: keeps the list from main and registers each pack's Live2D rig.
import { useSyncExternalStore } from 'react'
import { registerRig, unregisterRig, type Live2dCharacter } from '@shared/mascot/live2d'
import type { PackId, PackInfo, PackManifest, SignatureEffect } from '@shared/packs/manifest'
import { CHARACTER_LABELS, isBuiltinCharacter, type BuiltinCharacter } from './pictureLayout'

let packs: readonly PackInfo[] = []
let loaded = false
const listeners = new Set<() => void>()
const removed = new Set<(id: PackId) => void>()

export const getPacks = (): readonly PackInfo[] => packs
/** False until main has sent the list once, so a saved pack is not taken for a removed one. */
export const packsLoaded = (): boolean => loaded
export const packById = (id: string): PackInfo | undefined => packs.find((p) => p.id === id)

export function subscribePacks(l: () => void): () => void {
  listeners.add(l)
  return () => listeners.delete(l)
}
/** For caches keyed by pack: the id may come back later with other files. */
export function onPackRemoved(l: (id: PackId) => void): () => void {
  removed.add(l)
  return () => removed.delete(l)
}
export const usePacks = (): readonly PackInfo[] => useSyncExternalStore(subscribePacks, getPacks)

export function applyPacks(next: readonly PackInfo[]): void {
  const gone = packs.filter((p) => !next.some((n) => n.id === p.id))
  for (const p of gone) unregisterRig(p.id)
  for (const { id, manifest: m } of next) {
    registerRig(id, { ...m.motion, walkModel: m.models.walk !== undefined, seat: m.models.sit?.seat ?? null, halo: m.halo })
  }
  packs = next
  loaded = true
  for (const p of gone) for (const l of removed) l(p.id)
  for (const l of listeners) l()
}

/** Called once per window that draws the mascot. */
export function initPacks(): void {
  let pushed = false
  window.hub.packs.onChanged((list) => {
    pushed = true
    applyPacks(list)
  })
  window.hub.packs.list().then(
    // A change that arrived first is newer than this answer.
    (list) => !pushed && applyPacks(list),
    (e: unknown) => console.warn('[mascot] character packs did not load:', e)
  )
}

export const characterLabel = (c: Live2dCharacter): string => (isBuiltinCharacter(c) ? CHARACTER_LABELS[c] : (packById(c)?.manifest.name ?? 'Character pack'))
export function useCharacterLabel(c: Live2dCharacter): string {
  usePacks()
  return characterLabel(c)
}

const SIGNATURES: Record<BuiltinCharacter, SignatureEffect> = { shard: 'crystals', volt: 'arcs', nyx: 'halo' }
export const signatureOf = (c: Live2dCharacter): SignatureEffect => (isBuiltinCharacter(c) ? SIGNATURES[c] : (packById(c)?.manifest.signature ?? 'none'))

export const parameterMap = (c: Live2dCharacter): PackManifest['parameters'] | null => {
  const map = packById(c)?.manifest.parameters
  return map && Object.keys(map).length ? map : null
}
