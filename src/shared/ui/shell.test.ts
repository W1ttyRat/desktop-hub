import { describe, expect, it } from 'vitest'
import {
  clampSize,
  defaultShell,
  HOME_SECTIONS,
  isTerminalShortcut,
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
    const s = sanitizeShell({ sizes: { drawer: 5000, scripts: -1, terminal: 'big', gitDiff: 301.6 }, sides: { nav: 'right', drawer: 'top' }, collapsed: { scripts: true, band: true } })
    expect(s.sizes).toMatchObject({ drawer: SIZES.drawer.max, scripts: SIZES.scripts.min, terminal: SIZES.terminal.def, gitDiff: 302 })
    expect(s.sides).toMatchObject({ nav: 'right', drawer: 'right' })
    expect(s.collapsed).toEqual({ scripts: true })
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
    expect(keySize('dialog', 640, 'ArrowRight', 'x', 1, false)).toBe(656)
    expect(keySize('dialog', 640, 'ArrowRight', 'x', -1, false)).toBe(624)
    expect(keySize('terminal', 380, 'ArrowDown', 'y', 1, true)).toBe(444)
  })

  it('jumps to the ends, resets on Enter and ignores other keys', () => {
    expect(keySize('dialog', 300, 'Home', 'x', 1, false)).toBe(SIZES.dialog.min)
    expect(keySize('dialog', 300, 'End', 'x', 1, false)).toBe(SIZES.dialog.max)
    expect(keySize('dialog', 500, 'Enter', 'x', 1, false)).toBe(SIZES.dialog.def)
    expect(keySize('dialog', 300, 'ArrowUp', 'x', 1, false)).toBeNull()
    expect(clampSize('dialog', NaN)).toBe(SIZES.dialog.def)
  })

  it('matches only Ctrl+Shift+9 for the layout reset', () => {
    const k = { code: 'Digit9', control: true, meta: false, alt: false, shift: true }
    expect(isLayoutResetShortcut(k)).toBe(true)
    expect(isLayoutResetShortcut({ ...k, shift: false })).toBe(false)
    expect(isLayoutResetShortcut({ ...k, code: 'Digit0' })).toBe(false)
  })
})

describe('isTerminalShortcut', () => {
  const key = { code: 'Backquote', ctrlKey: true, metaKey: false, altKey: false, shiftKey: false }
  it('matches Ctrl+backquote only', () => {
    expect(isTerminalShortcut(key)).toBe(true)
    expect(isTerminalShortcut({ ...key, ctrlKey: false })).toBe(false)
    expect(isTerminalShortcut({ ...key, altKey: true })).toBe(false)
    expect(isTerminalShortcut({ ...key, code: 'KeyK' })).toBe(false)
  })
})
