import Store from 'electron-store'
import { parseSaved, presetName, putPreset, sanitizePresets, type Layout, type LayoutPreset } from '@shared/ui/layout'
import { sanitizeShell, type ShellPrefs } from '@shared/ui/shell'

export interface LayoutStore {
  get(page: string): Layout | null
  set(page: string, layout: unknown): void
  reset(page: string): void
  /** Named layouts of a page; each call returns the page's list. */
  presets(page: string): LayoutPreset[]
  savePreset(page: string, name: unknown, layout: unknown): LayoutPreset[]
  deletePreset(page: string, name: unknown): LayoutPreset[]
  getShell(): ShellPrefs
  setShell(shell: unknown): ShellPrefs
  /** Every page's panels and the shell back to default. */
  resetAll(): ShellPrefs
}

export interface LayoutKv {
  get(): Record<string, Layout>
  set(v: Record<string, Layout>): void
  getShell(): unknown
  setShell(v: ShellPrefs): void
  getPresets(): Record<string, unknown>
  setPresets(v: Record<string, LayoutPreset[]>): void
}

export function createLayoutStoreOn(kv: LayoutKv): LayoutStore {
  const setShell = (raw: unknown): ShellPrefs => {
    const next = sanitizeShell(raw)
    kv.setShell(next)
    return next
  }
  const presets = (p: string): LayoutPreset[] => sanitizePresets(kv.getPresets()[p])
  const storePresets = (p: string, list: LayoutPreset[]): LayoutPreset[] => {
    kv.setPresets({ ...(kv.getPresets() as Record<string, LayoutPreset[]>), [p]: list })
    return list
  }
  return {
    presets,
    savePreset: (p, name, layout) => storePresets(p, putPreset(presets(p), name, layout)),
    deletePreset: (p, name) => storePresets(p, presets(p).filter((x) => x.name !== presetName(name))),
    getShell: () => sanitizeShell(kv.getShell()),
    setShell,
    resetAll: () => {
      kv.set({})
      return setShell(undefined)
    },
    get: (p) => kv.get()[p] ?? null,
    set: (p, layout) => {
      const l = parseSaved(layout)
      if (!l) throw new Error('Invalid layout')
      kv.set({ ...kv.get(), [p]: l })
    },
    reset: (p) => {
      const { [p]: _gone, ...rest } = kv.get()
      kv.set(rest)
    }
  }
}

let shared: LayoutStore | null = null

/** Saved panel layouts per page, in the hub's userData (`layouts.json`). */
export function createLayoutStore(): LayoutStore {
  if (shared) return shared
  const store = new Store<{ pages: Record<string, Layout>; shell?: ShellPrefs; presets: Record<string, LayoutPreset[]> }>({
    name: 'layouts',
    clearInvalidConfig: true,
    defaults: { pages: {}, presets: {} }
  })
  shared = createLayoutStoreOn({
    get: () => store.get('pages'),
    set: (v) => store.set('pages', v),
    getShell: () => store.get('shell'),
    setShell: (v) => store.set('shell', v),
    getPresets: () => store.get('presets'),
    setPresets: (v) => store.set('presets', v)
  })
  return shared
}
