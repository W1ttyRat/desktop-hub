import { describe, expect, it, vi } from 'vitest'
import { createHotkeyManager, type ShortcutApi } from './hotkey'

function fakeApi(taken: string[] = []): ShortcutApi & { held: Set<string>; cbs: Map<string, () => void> } {
  const held = new Set<string>()
  const cbs = new Map<string, () => void>()
  return {
    held,
    cbs,
    register: (a, cb) => {
      if (taken.includes(a)) return false
      held.add(a)
      cbs.set(a, cb)
      return true
    },
    unregister: (a) => void held.delete(a),
    isRegistered: (a) => held.has(a)
  }
}

describe('hotkey manager', () => {
  it('registers and triggers', () => {
    const api = fakeApi()
    const cb = vi.fn()
    const m = createHotkeyManager(api, cb)
    expect(m.apply({ enabled: true, accelerator: 'alt+ctrl+space' })).toMatchObject({
      registered: true,
      accelerator: 'Ctrl+Alt+Space',
      error: null
    })
    api.cbs.get('Ctrl+Alt+Space')!()
    expect(cb).toHaveBeenCalledOnce()
  })
  it('reports a conflict instead of throwing', () => {
    const m = createHotkeyManager(fakeApi(['Ctrl+Alt+Space']), () => {})
    const s = m.apply({ enabled: true, accelerator: 'Ctrl+Alt+Space' })
    expect(s.registered).toBe(false)
    expect(s.error).toMatch(/already used/)
  })
  it('swaps shortcuts and releases the old one', () => {
    const api = fakeApi()
    const m = createHotkeyManager(api, () => {})
    m.apply({ enabled: true, accelerator: 'Ctrl+Alt+Space' })
    m.apply({ enabled: true, accelerator: 'Ctrl+Alt+J' })
    expect([...api.held]).toEqual(['Ctrl+Alt+J'])
  })
  it('a failed new combo leaves nothing registered', () => {
    const api = fakeApi(['Ctrl+Alt+J'])
    const m = createHotkeyManager(api, () => {})
    m.apply({ enabled: true, accelerator: 'Ctrl+Alt+Space' })
    m.apply({ enabled: true, accelerator: 'Ctrl+Alt+J' })
    expect(api.held.size).toBe(0)
  })
  it('disabled releases; invalid reports', () => {
    const api = fakeApi()
    const m = createHotkeyManager(api, () => {})
    m.apply({ enabled: true, accelerator: 'Ctrl+Alt+Space' })
    expect(m.apply({ enabled: false, accelerator: 'Ctrl+Alt+Space' }).registered).toBe(false)
    expect(api.held.size).toBe(0)
    expect(m.apply({ enabled: true, accelerator: 'K' }).error).toBeTruthy()
  })
})
