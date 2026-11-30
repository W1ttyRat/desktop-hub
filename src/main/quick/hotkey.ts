import { parseAccelerator, type HotkeySettings, type HotkeyState } from '@shared/ui/hotkey'

/** The slice of Electron's `globalShortcut` we use (injectable for tests). */
export interface ShortcutApi {
  register(accelerator: string, cb: () => void): boolean
  unregister(accelerator: string): void
  isRegistered(accelerator: string): boolean
}

export interface HotkeyManager {
  /** Register per settings (releases the previous one first); never throws. */
  apply(next: HotkeySettings): HotkeyState
  state(): HotkeyState
  dispose(): void
}

export function createHotkeyManager(api: ShortcutApi, onTrigger: () => void): HotkeyManager {
  let current: HotkeyState = { enabled: false, accelerator: '', registered: false, error: null }

  const release = (): void => {
    if (current.registered) {
      try {
        api.unregister(current.accelerator)
      } catch {
        /* already gone */
      }
    }
    current = { ...current, registered: false }
  }

  return {
    apply(next) {
      release()
      if (!next.enabled) return (current = { ...next, registered: false, error: null })
      const parsed = parseAccelerator(next.accelerator)
      if (!parsed.ok) return (current = { ...next, registered: false, error: parsed.error })
      let ok = false
      try {
        ok = api.register(parsed.accelerator, onTrigger)
      } catch {
        ok = false
      }
      // register() is false when another app owns the combination.
      current = ok
        ? { enabled: true, accelerator: parsed.accelerator, registered: true, error: null }
        : {
            enabled: true,
            accelerator: parsed.accelerator,
            registered: false,
            error: `${parsed.accelerator} is already used by another app or the system. Pick a different combination.`
          }
      return current
    },
    state: () => current,
    dispose: release
  }
}
