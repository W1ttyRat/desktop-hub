import { DEFAULT_ART_STYLE, isArtStyle, type ArtStyle } from '@shared/sprites'
import { MASCOT_CHARACTERS, type MascotCharacter } from './pictureLayout'

/**
 * Phase 37d: the art style (Smooth / Pixel / Illustrated) is chosen per character. Stored in localStorage, which the
 * HUD and pet windows share; the `storage` event carries a change to the other window (same pattern as `characters.ts`).
 * Shard also reads the old single key `mascot.artStyle` until she has her own.
 */
const key = (c: MascotCharacter): string => `mascot.artStyle.${c}`
const LEGACY = 'mascot.artStyle'

function read(c: MascotCharacter): ArtStyle {
  try {
    const v = localStorage.getItem(key(c)) ?? (c === 'shard' ? localStorage.getItem(LEGACY) : null)
    return isArtStyle(v) ? v : DEFAULT_ART_STYLE
  } catch {
    return DEFAULT_ART_STYLE
  }
}

const current = Object.fromEntries(MASCOT_CHARACTERS.map((c) => [c, read(c)])) as Record<MascotCharacter, ArtStyle>
const listeners = new Set<() => void>()
const emit = (): void => listeners.forEach((l) => l())

window.addEventListener('storage', (e) => {
  const c = MASCOT_CHARACTERS.find((x) => key(x) === e.key)
  if (!c) return
  const next = read(c)
  if (next === current[c]) return
  current[c] = next
  emit()
})

export const getArtStyle = (c: MascotCharacter): ArtStyle => current[c]

export function setArtStyle(c: MascotCharacter, s: ArtStyle): void {
  current[c] = s
  try {
    localStorage.setItem(key(c), s)
  } catch {
    /* applies for this run only */
  }
  emit()
}

export function subscribeArtStyle(l: () => void): () => void {
  listeners.add(l)
  return () => listeners.delete(l)
}
