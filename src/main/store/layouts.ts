import Store from 'electron-store'
import { parseSaved, type Layout } from '@shared/layout'

export interface LayoutStore {
  get(page: string): Layout | null
  set(page: string, layout: unknown): void
  reset(page: string): void
}

export interface LayoutKv {
  get(): Record<string, Layout>
  set(v: Record<string, Layout>): void
}

export function createLayoutStoreOn(kv: LayoutKv): LayoutStore {
  return {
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
  const store = new Store<{ pages: Record<string, Layout> }>({ name: 'layouts', clearInvalidConfig: true, defaults: { pages: {} } })
  shared = createLayoutStoreOn({ get: () => store.get('pages'), set: (v) => store.set('pages', v) })
  return shared
}
