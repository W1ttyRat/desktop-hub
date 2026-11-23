import { describe, expect, it } from 'vitest'
import { filterPalette, fuzzyScore, type PaletteItem } from './palette'

const mk = (id: string, label: string, group = 'Project', hint?: string): PaletteItem => ({ id, group, label, hint })

describe('fuzzyScore', () => {
  it('ranks prefix < word start < inside < scattered', () => {
    const p = fuzzyScore('hub', 'hub core')!
    const w = fuzzyScore('hub', 'desktop hub')!
    const i = fuzzyScore('hub', 'github')!
    const s = fuzzyScore('hb', 'hub')!
    expect(p).toBeLessThan(w)
    expect(w).toBeLessThan(i)
    expect(i).toBeLessThan(s)
  })
  it('rejects far-apart scattered letters', () => expect(fuzzyScore('amber', 'open claude session: cms-boot')).toBeNull())
  it('null when letters are missing', () => expect(fuzzyScore('xyz', 'hub')).toBeNull())
})

describe('filterPalette', () => {
  const items = [mk('a', 'Desktop Hub'), mk('b', 'Theme: Amber', 'Theme'), mk('c', 'Build', 'Script', 'Desktop Hub')]
  it('keeps order for empty query', () => expect(filterPalette(items, '').map((x) => x.id)).toEqual(['a', 'b', 'c']))
  it('label matches beat hint matches', () => expect(filterPalette(items, 'desk').map((x) => x.id)).toEqual(['a', 'c']))
  it('matches group text', () => expect(filterPalette(items, 'theme').map((x) => x.id)).toEqual(['b']))
  it('drops non-matches', () => expect(filterPalette(items, 'zzz')).toEqual([]))
})
