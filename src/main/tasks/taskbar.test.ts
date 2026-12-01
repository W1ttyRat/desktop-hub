// Tests for the HUD taskbar signals: overlay dot, progress bar, re-apply on show and flashing.
import { describe, expect, it, vi } from 'vitest'
import type { NativeImage } from 'electron'
import type { Task } from '@shared/notifications/tasks'
import { createTaskbarSignals } from './taskbar'

const task = (p: Partial<Task> = {}): Task => ({
  id: 'a', kind: 'session', path: 'C:\\x', name: 'x', state: 'running', summary: '', permission: null, since: 1, ...p
})

function setup(flashOn = true) {
  const state = { visible: true, focused: false }
  const handlers: Record<string, () => void> = {}
  const win = {
    isDestroyed: () => false,
    isVisible: () => state.visible,
    isFocused: () => state.focused,
    setOverlayIcon: vi.fn(),
    setProgressBar: vi.fn(),
    flashFrame: vi.fn(),
    on: (event: string, cb: () => void) => (handlers[event] = cb)
  }
  const signals = createTaskbarSignals(win, (c) => c.join(',') as unknown as NativeImage, () => flashOn)
  return { win, state, handlers, signals }
}

describe('taskbar signals', () => {
  it('shows the tray colour and an indeterminate bar while a session runs', () => {
    const { win, signals } = setup()
    signals.update([task()])
    expect(win.setOverlayIcon).toHaveBeenLastCalledWith('64,220,130', '1 running')
    expect(win.setProgressBar).toHaveBeenLastCalledWith(2, { mode: 'indeterminate' })
  })

  it('clears both when quiet, and keeps the bar off for scripts', () => {
    const { win, signals } = setup()
    signals.update([task({ state: 'done' })])
    expect(win.setOverlayIcon).toHaveBeenLastCalledWith(null, '')
    expect(win.setProgressBar).toHaveBeenLastCalledWith(-1)
    signals.update([task({ kind: 'script' })])
    expect(win.setProgressBar).toHaveBeenLastCalledWith(-1)
  })

  it('applies the current state again when the window is shown', () => {
    const { win, handlers, signals } = setup()
    signals.update([task({ state: 'failed' })])
    win.setOverlayIcon.mockClear()
    vi.useFakeTimers()
    handlers.show?.()
    expect(win.setOverlayIcon).toHaveBeenCalledWith('255,64,64', '1 failed')
    win.setOverlayIcon.mockClear()
    vi.runAllTimers()
    expect(win.setOverlayIcon).toHaveBeenCalledWith('255,64,64', '1 failed')
    vi.useRealTimers()
  })

  it('flashes an unfocused window and stops on focus', () => {
    const { win, handlers, signals } = setup()
    signals.flash(task({ state: 'waiting' }))
    expect(win.flashFrame).toHaveBeenLastCalledWith(true)
    handlers.focus?.()
    expect(win.flashFrame).toHaveBeenLastCalledWith(false)
  })

  it('does not flash when focused, hidden, switched off, or for scripts and outside sessions', () => {
    const a = setup()
    a.state.focused = true
    a.signals.flash(task())
    a.state.focused = false
    a.state.visible = false
    a.signals.flash(task())
    a.state.visible = true
    a.signals.flash(task({ kind: 'script' }))
    a.signals.flash(task({ outside: true }))
    expect(a.win.flashFrame).not.toHaveBeenCalled()
    const b = setup(false)
    b.signals.flash(task())
    expect(b.win.flashFrame).not.toHaveBeenCalled()
  })
})
