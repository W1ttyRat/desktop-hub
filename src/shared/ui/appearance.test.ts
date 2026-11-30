import { describe, expect, it } from 'vitest'
import {
  applyZoomAction, contrast, DEFAULT_APPEARANCE, minWindowSize, MIN_CONTRAST, readableAccent, sanitizeAppearance, zoomShortcut,
  type KeyInput
} from './appearance'

const key = (p: Partial<KeyInput>): KeyInput => ({ key: '', code: '', control: true, meta: false, alt: false, shift: false, ...p })

describe('sanitizeAppearance', () => {
  it('gives the defaults for unreadable input', () => {
    for (const raw of [null, undefined, 'x', 5, {}]) expect(sanitizeAppearance(raw)).toEqual(DEFAULT_APPEARANCE)
  })
  it('clamps numbers, snaps the scale and drops unknown ids', () => {
    const a = sanitizeAppearance({ uiScale: 999, chatSize: 2, codeSize: NaN, uiFont: 'comic', density: 'huge', accent: 'url(x)' })
    expect(a).toEqual({ ...DEFAULT_APPEARANCE, uiScale: 175, chatSize: 11 })
    expect(sanitizeAppearance({ uiScale: 1 }).uiScale).toBe(75)
    expect(sanitizeAppearance({ uiScale: 113 }).uiScale).toBe(115)
  })
  it('keeps valid values', () => {
    const a = { uiScale: 150, chatSize: 18, codeSize: 16, uiFont: 'verdana', codeFont: 'courier', density: 'roomy', accent: '#aabbcc' }
    expect(sanitizeAppearance(a)).toEqual(a)
  })
})

describe('readableAccent', () => {
  it('leaves a readable colour alone and lightens a dark one', () => {
    expect(readableAccent('#ffb454', '#132030')).toBe('#ffb454')
    for (const c of ['#000000', '#102060', '#400000', '#132030'])
      expect(contrast(readableAccent(c, '#132030'), '#132030')).toBeGreaterThanOrEqual(MIN_CONTRAST)
  })
  it('darkens on a light background', () => {
    expect(contrast(readableAccent('#ffff00', '#ffffff'), '#ffffff')).toBeGreaterThanOrEqual(MIN_CONTRAST)
  })
})

describe('zoom shortcuts', () => {
  it('maps Ctrl+plus, minus, 0 and Ctrl+Shift+0', () => {
    expect(zoomShortcut(key({ key: '+', code: 'Minus' }))).toBe('in')
    expect(zoomShortcut(key({ key: '=', code: 'Equal' }))).toBe('in')
    expect(zoomShortcut(key({ key: '-', code: 'Slash' }))).toBe('out')
    expect(zoomShortcut(key({ key: '0', code: 'Digit0' }))).toBe('reset')
    expect(zoomShortcut(key({ key: '=', code: 'Digit0', shift: true }))).toBe('reset-all')
    expect(zoomShortcut(key({ key: ')', code: 'Digit0', shift: true }))).toBe('reset-all')
  })
  it('ignores other keys, AltGr and keys without Ctrl', () => {
    expect(zoomShortcut(key({ key: 'k', code: 'KeyK' }))).toBeNull()
    expect(zoomShortcut(key({ key: '0', code: 'Digit0', alt: true }))).toBeNull()
    expect(zoomShortcut(key({ key: '+', control: false }))).toBeNull()
  })
  it('steps within the limits and restores the defaults', () => {
    const big = { ...DEFAULT_APPEARANCE, uiScale: 170, chatSize: 20 }
    expect(applyZoomAction(big, 'in').uiScale).toBe(175)
    expect(applyZoomAction({ ...big, uiScale: 80 }, 'out').uiScale).toBe(75)
    expect(applyZoomAction(big, 'reset')).toEqual({ ...big, uiScale: 100 })
    expect(applyZoomAction(big, 'reset-all')).toEqual(DEFAULT_APPEARANCE)
  })
})

describe('minWindowSize', () => {
  const work = { width: 1536, height: 824 }
  it('keeps 900x600 at small scales', () => {
    expect(minWindowSize(75, work)).toEqual({ width: 900, height: 600 })
  })
  it('grows with the scale but never past the work area', () => {
    expect(minWindowSize(175, work)).toEqual({ width: 1225, height: 770 })
    expect(minWindowSize(175, { width: 1100, height: 700 })).toEqual({ width: 1100, height: 700 })
  })
})
