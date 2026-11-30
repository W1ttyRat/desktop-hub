// Tests that removing a character pack drops its saved bond, so a later pack with the same id starts fresh.
import { afterAll, describe, expect, it, vi } from 'vitest'
import { builtinManifest } from '@shared/packs/builtin'
import { addToBond, pointsOf } from './bondStore'
import { setCharacter } from './characters'
import { applyPacks } from './packs'

vi.hoisted(() => {
  const saved = new Map<string, string>()
  vi.stubGlobal('localStorage', { getItem: (k: string) => saved.get(k) ?? null, setItem: (k: string, v: string) => saved.set(k, v) })
  vi.stubGlobal('window', { addEventListener: () => {} })
})
afterAll(() => vi.unstubAllGlobals())

describe('bond of a removed pack', () => {
  it('is deleted, and the others are kept', () => {
    applyPacks([{ id: 'pack:spark', manifest: builtinManifest('volt'), portrait: null }])
    setCharacter('nyx')
    addToBond('session')
    setCharacter('pack:spark')
    addToBond('session')
    expect(pointsOf('pack:spark')).toBeGreaterThan(0)
    applyPacks([])
    expect(pointsOf('pack:spark')).toBe(0)
    expect(pointsOf('nyx')).toBeGreaterThan(0)
  })
})
