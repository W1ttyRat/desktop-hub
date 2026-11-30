// Phase 72: the saved bond of each character (localStorage), with a change signal for the Mascot page.
import { addBond, bondLevel, bondPoints, sanitizeBond, type BondEntry, type BondGain } from '@shared/mascot/bond'
import { getCharacter } from './characters'
import { onPackRemoved } from './packs'
import type { MascotCharacter } from './pictureLayout'

const KEY = 'mascot.bond'
const listeners = new Set<() => void>()
let version = 0

function readAll(): Partial<Record<MascotCharacter, unknown>> {
  try {
    const v: unknown = JSON.parse(localStorage.getItem(KEY) ?? '{}')
    return typeof v === 'object' && v !== null ? v : {}
  } catch {
    return {}
  }
}

const entry = (c: MascotCharacter, now: number): BondEntry => sanitizeBond(readAll()[c], now)

export const pointsOf = (c: MascotCharacter): number => bondPoints(entry(c, Date.now()), Date.now())

export const currentLevel = (): number => bondLevel(pointsOf(getCharacter()))

export function addToBond(gain: BondGain): void {
  const c = getCharacter()
  const now = Date.now()
  try {
    localStorage.setItem(KEY, JSON.stringify({ ...readAll(), [c]: addBond(entry(c, now), gain, now) }))
  } catch {
    return // storage unavailable: the bond does not grow this run
  }
  version++
  for (const l of listeners) l()
}

/** A pack imported later may get the same id, and must not inherit this bond. */
function forgetBond(c: MascotCharacter): void {
  const all = readAll()
  if (!(c in all)) return
  delete all[c]
  try {
    localStorage.setItem(KEY, JSON.stringify(all))
  } catch {
    return // storage unavailable: the saved bond stays
  }
  version++
  for (const l of listeners) l()
}

onPackRemoved(forgetBond)

export const bondVersion = (): number => version

export function subscribeBond(l: () => void): () => void {
  listeners.add(l)
  return () => listeners.delete(l)
}
