import { describe, expect, it } from 'vitest'
import { THEMES } from '../ipc'
import { DEFAULT_THEME, LEGACY_THEME_IDS, migrateThemeId } from './theme'

describe('migrateThemeId', () => {
  it('keeps every new id', () => {
    for (const t of THEMES) expect(migrateThemeId(t)).toBe(t)
  })
  it('maps old ids to the nearest new one', () => {
    expect(migrateThemeId('violet-mint')).toBe('steel-amber')
    expect(migrateThemeId('amber-ice')).toBe('oxide-bone')
    expect(migrateThemeId('crimson-white')).toBe('phosphor-lime')
    for (const t of LEGACY_THEME_IDS) expect(THEMES).toContain(migrateThemeId(t))
  })
  it('falls back to the default for junk', () => {
    expect(migrateThemeId(undefined)).toBe(DEFAULT_THEME)
    expect(migrateThemeId(42)).toBe(DEFAULT_THEME)
    expect(migrateThemeId('nope')).toBe(DEFAULT_THEME)
  })
})
