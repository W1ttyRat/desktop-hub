import shardUrl from './art/shard.png'
import voltUrl from './art/volt.png'
import nyxUrl from './art/nyx.png'
import { DEFAULT_CHARACTER, isMascotCharacter, maskFromAlpha, type AlphaMask, type MascotCharacter } from './pictureLayout'

/**
 * Which mascot character is shown (HUD, roaming layer and pet window). Stored in localStorage, which the HUD and pet
 * windows share; the `storage` event carries a change to the other window.
 */
const KEY = 'mascot.character'
const URLS: Record<Exclude<MascotCharacter, 'classic'>, string> = { shard: shardUrl, volt: voltUrl, nyx: nyxUrl }

function read(): MascotCharacter {
  try {
    const v = localStorage.getItem(KEY)
    return isMascotCharacter(v) ? v : DEFAULT_CHARACTER
  } catch {
    return DEFAULT_CHARACTER
  }
}

let current = read()
const listeners = new Set<() => void>()
const emit = (): void => listeners.forEach((l) => l())

window.addEventListener('storage', (e) => {
  if (e.key !== KEY) return
  const next = read()
  if (next === current) return
  current = next
  emit()
})

export function getCharacter(): MascotCharacter {
  return current
}

export function setCharacter(c: MascotCharacter): void {
  current = c
  try {
    localStorage.setItem(KEY, c)
  } catch {
    /* applies for this run only */
  }
  emit()
}

export function subscribeCharacter(l: () => void): () => void {
  listeners.add(l)
  return () => listeners.delete(l)
}

export interface Picture {
  img: HTMLImageElement
  mask: AlphaMask
}

const MASK_H = 120
const pictures = new Map<MascotCharacter, Picture | 'loading'>()

/** The loaded picture of a character, or null while it loads (and always for `classic`). Loads once, then cached. */
export function pictureOf(c: MascotCharacter): Picture | null {
  if (c === 'classic') return null
  const have = pictures.get(c)
  if (have) return have === 'loading' ? null : have
  pictures.set(c, 'loading')
  const img = new Image()
  img.onload = (): void => {
    const h = MASK_H
    const w = Math.max(1, Math.round((img.naturalWidth / img.naturalHeight) * h))
    const cv = document.createElement('canvas')
    cv.width = w
    cv.height = h
    const ctx = cv.getContext('2d', { willReadFrequently: true })
    if (!ctx) return
    ctx.drawImage(img, 0, 0, w, h)
    const data = ctx.getImageData(0, 0, w, h).data
    const alpha = new Uint8Array(w * h)
    for (let i = 0; i < w * h; i++) alpha[i] = data[i * 4 + 3]
    pictures.set(c, { img, mask: maskFromAlpha(alpha, w, h) })
    emit()
  }
  img.onerror = (): void => {
    pictures.delete(c)
  }
  img.src = URLS[c]
  return null
}
