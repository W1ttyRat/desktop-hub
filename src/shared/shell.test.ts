import { describe, expect, it } from 'vitest'
import {
  clampSize,
  defaultShell,
  HOME_SECTIONS,
  isLayoutResetShortcut,
  keySize,
  moveSection,
  sanitizeShell,
  setSectionHidden,
  shownSections,
  SIZES
} from './shell'

describe('sanitizeShell', () => {
  it('gives the defaults for anything unreadable', () => {
    for (const raw of [undefined, null, 3, 'x', [], {}]) expect(sanitizeShell(raw)).toEqual(defaultShell())
  })

  it('clamps sizes and drops bad values', () => {
    const s = sanitizeShell({ sizes: { aside: 5000, scripts: -1, terminal: 'big', gitDiff: 301.6 }, sides: { nav: 'right', aside: 'top' }, collapsed: { aside: true, band: 'yes' } })
    expect(s.sizes).toMatchObject({ aside: SIZES.aside.max, scripts: SIZES.scripts.min, terminal: SIZES.terminal.def, gitDiff: 302 })
    expect(s.sides).toMatchObject({ nav: 'right', aside: 'right' })
    expect(s.collapsed).toEqual({ aside: true, scripts: false, band: false })
  })

  it('keeps every section exactly once and places new ones after their default neighbour', () => {
    const saved = HOME_SECTIONS.filter((s) => s !== 'stats').reverse()
    const { order } = sanitizeShell({ nav: { order: [...saved, 'gone', saved[0]] } }).nav
    expect([...order].sort()).toEqual([...HOME_SECTIONS].sort())
    expect(order.indexOf('stats')).toBe(order.indexOf('usage') + 1)
  })

  it('never hides appearance or settings', () => {
    expect(sanitizeShell({ nav: { hidden: ['appearance', 'settings', 'usage', 'usage'] } }).nav.hidden).toEqual(['usage'])
  })
})

describe('rail', () => {
  const nav = defaultShell().nav

  it('moves a section and clamps the target', () => {
    expect(moveSection(nav, 'settings', -4).order[0]).toBe('settings')
    expect(moveSection(nav, 'projects', 99).order.at(-1)).toBe('projects')
  })

  it('hides and shows, leaving the protected ones', () => {
    const hidden = setSectionHidden(nav, 'usage', true)
    expect(shownSections(hidden)).not.toContain('usage')
    expect(shownSections(setSectionHidden(hidden, 'usage', false))).toEqual(nav.order)
    expect(setSectionHidden(nav, 'settings', true).hidden).toEqual([])
  })
})

describe('splitter keys', () => {
  it('steps in the growing direction', () => {
    expect(keySize('aside', 300, 'ArrowRight', 'x', 1, false)).toBe(316)
    expect(keySize('aside', 300, 'ArrowRight', 'x', -1, false)).toBe(284)
    expect(keySize('terminal', 380, 'ArrowDown', 'y', 1, true)).toBe(444)
  })

  it('jumps to the ends, resets on Enter and ignores other keys', () => {
    expect(keySize('aside', 300, 'Home', 'x', 1, false)).toBe(SIZES.aside.min)
    expect(keySize('aside', 300, 'End', 'x', 1, false)).toBe(SIZES.aside.max)
    expect(keySize('aside', 500, 'Enter', 'x', 1, false)).toBe(SIZES.aside.def)
    expect(keySize('aside', 300, 'ArrowUp', 'x', 1, false)).toBeNull()
    expect(clampSize('aside', NaN)).toBe(SIZES.aside.def)
  })

  it('matches only Ctrl+Shift+9 for the layout reset', () => {
    const k = { code: 'Digit9', control: true, meta: false, alt: false, shift: true }
    expect(isLayoutResetShortcut(k)).toBe(true)
    expect(isLayoutResetShortcut({ ...k, shift: false })).toBe(false)
    expect(isLayoutResetShortcut({ ...k, code: 'Digit0' })).toBe(false)
  })
})
