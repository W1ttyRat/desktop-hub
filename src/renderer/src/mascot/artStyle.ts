import { isLive2dCharacter, type MascotStyle } from '@shared/mascot/live2d'
import { ART_STYLES, DEFAULT_ART_STYLE, isArtStyle } from '@shared/mascot/sprites'
import { isPackId } from '@shared/packs/manifest'
import { MASCOT_CHARACTERS, type BuiltinCharacter, type MascotCharacter } from './pictureLayout'

/**
 * Phase 37d: the art style (Smooth / Pixel / Illustrated, plus Live2D where there is a model, phase 40) is chosen per character. Stored in localStorage, which the
 * HUD and pet windows share; the `storage` event carries a change to the other window (same pattern as `characters.ts`).
 * Shard also reads the old single key `mascot.artStyle` until she has her own.
 */
const key = (c: MascotCharacter): string => `mascot.artStyle.${c}`
const LEGACY = 'mascot.artStyle'

/** The styles a character can be shown in. */
export const stylesOf = (c: MascotCharacter): readonly MascotStyle[] => (isPackId(c) ? ['live2d'] : isLive2dCharacter(c) ? [...ART_STYLES, 'live2d'] : ART_STYLES)

function read(c: MascotCharacter): MascotStyle {
  try {
    const v = localStorage.getItem(key(c)) ?? (c === 'shard' ? localStorage.getItem(LEGACY) : null)
    if (v === 'live2d' && isLive2dCharacter(c)) return v
    return isArtStyle(v) ? v : DEFAULT_ART_STYLE
  } catch {
    return DEFAULT_ART_STYLE
  }
}

const current = Object.fromEntries(MASCOT_CHARACTERS.map((c) => [c, read(c)])) as Record<BuiltinCharacter, MascotStyle>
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

/** A pack has no strips: it is always Live2D. */
export const getArtStyle = (c: MascotCharacter): MascotStyle => (isPackId(c) ? 'live2d' : current[c])

export function setArtStyle(c: MascotCharacter, s: MascotStyle): void {
  if (isPackId(c)) return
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
