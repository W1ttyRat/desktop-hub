/** Renderer copy of the shell layout (phase 56): one store for every splitter, mirrored to `--sz-*` CSS variables. */
import { useSyncExternalStore } from 'react'
import { clampSize, defaultShell, SIZE_KEYS, type ShellPrefs, type SizeKey } from '@shared/ui/shell'
import { COMPOSER_STORAGE_KEY } from '../chat/composerRows'

/** Fired on window after "reset layout", for state kept elsewhere (panel grids, prompt box height). */
export const LAYOUT_RESET_EVENT = 'hub:layout-reset'

let current: ShellPrefs = defaultShell()
const listeners = new Set<() => void>()

function apply(next: ShellPrefs): void {
  current = next
  const style = document.documentElement.style
  for (const k of SIZE_KEYS) style.setProperty(`--sz-${k}`, `${next.sizes[k]}px`)
  listeners.forEach((l) => l())
}

const subscribe = (l: () => void): (() => void) => {
  listeners.add(l)
  return () => listeners.delete(l)
}

export const getShell = (): ShellPrefs => current
export const useShell = (): ShellPrefs => useSyncExternalStore(subscribe, getShell)

const persist = (): void => void window.hub.shell.set(current).catch(() => undefined)

export function updateShell(patch: Partial<ShellPrefs>): void {
  apply({ ...current, ...patch })
  persist()
}

/** `save: false` while a drag is running; the drop saves once. */
export function setSize(key: SizeKey, value: number, save = true): void {
  apply({ ...current, sizes: { ...current.sizes, [key]: clampSize(key, value) } })
  if (save) persist()
}

export const resetLayout = (): void => void window.hub.shell.reset().catch(() => undefined)

/** Load the stored layout and follow resets. Returns the unsubscribe. */
export function watchShell(): () => void {
  void window.hub.shell.get().then(apply)
  return window.hub.shell.onReset((next) => {
    try {
      localStorage.removeItem(COMPOSER_STORAGE_KEY)
    } catch {
      /* storage unavailable */
    }
    apply(next)
    window.dispatchEvent(new Event(LAYOUT_RESET_EVENT))
  })
}
