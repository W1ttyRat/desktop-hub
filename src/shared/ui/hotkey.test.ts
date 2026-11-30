import { describe, expect, it } from 'vitest'
import { acceleratorFromEvent, DEFAULT_HOTKEY, parseAccelerator, sanitizeHotkey } from './hotkey'

describe('parseAccelerator', () => {
  it('normalises and orders', () => {
    expect(parseAccelerator('alt+ctrl+space')).toEqual({ ok: true, accelerator: 'Ctrl+Alt+Space' })
    expect(parseAccelerator('CommandOrControl+shift+k')).toEqual({ ok: true, accelerator: 'Ctrl+Shift+K' })
    expect(parseAccelerator('Ctrl+f12')).toEqual({ ok: true, accelerator: 'Ctrl+F12' })
  })
  it('rejects unusable input', () => {
    expect(parseAccelerator('').ok).toBe(false)
    expect(parseAccelerator('K').ok).toBe(false)
    expect(parseAccelerator('Ctrl+Alt').ok).toBe(false)
    expect(parseAccelerator('Ctrl+A+B').ok).toBe(false)
    expect(parseAccelerator('Ctrl+Banana').ok).toBe(false)
    expect(parseAccelerator(5).ok).toBe(false)
  })
})

describe('acceleratorFromEvent', () => {
  const ev = (code: string, m: Partial<Record<'ctrlKey' | 'altKey' | 'shiftKey' | 'metaKey', boolean>> = {}) => ({
    code,
    ctrlKey: false,
    altKey: false,
    shiftKey: false,
    metaKey: false,
    ...m
  })
  it('builds from physical keys', () => {
    expect(acceleratorFromEvent(ev('KeyJ', { ctrlKey: true, shiftKey: true }))).toBe('Ctrl+Shift+J')
    expect(acceleratorFromEvent(ev('Space', { ctrlKey: true, altKey: true }))).toBe('Ctrl+Alt+Space')
    expect(acceleratorFromEvent(ev('ArrowUp', { altKey: true }))).toBe('Alt+Up')
  })
  it('ignores bare modifiers and modifier-less keys', () => {
    expect(acceleratorFromEvent(ev('ControlLeft', { ctrlKey: true }))).toBeNull()
    expect(acceleratorFromEvent(ev('KeyA'))).toBeNull()
  })
})

describe('sanitizeHotkey', () => {
  it('falls back to defaults', () => {
    expect(sanitizeHotkey(null)).toEqual(DEFAULT_HOTKEY)
    expect(sanitizeHotkey({ enabled: false, accelerator: 'nope' })).toEqual({ enabled: false, accelerator: DEFAULT_HOTKEY.accelerator })
  })
})
