/** Claude sessions outside the hub (phase 70): settings and state shared by main and renderer. */

export interface OutsideSettings {
  /** Read the session logs and show outside sessions (mascot and task list). */
  watch: boolean
  /** Add the hub's hook to the user-level Claude settings for live "waiting for permission" signals. */
  hooks: boolean
}

export const DEFAULT_OUTSIDE: OutsideSettings = { watch: true, hooks: false }

export interface OutsideState extends OutsideSettings {
  /** The user-level Claude settings file the hook goes into. */
  settingsPath: string
  /** Why the hook could not be added or removed. */
  error?: string
}

/** Hooks only say that a question was asked; the logs show that it was answered, so hooks need watching. */
export const requireWatch = (s: OutsideSettings): OutsideSettings => ({ watch: s.watch, hooks: s.watch && s.hooks })

export function sanitizeOutside(v: unknown): OutsideSettings {
  const r = typeof v === 'object' && v !== null ? (v as Record<string, unknown>) : {}
  return {
    watch: typeof r.watch === 'boolean' ? r.watch : DEFAULT_OUTSIDE.watch,
    hooks: typeof r.hooks === 'boolean' ? r.hooks : DEFAULT_OUTSIDE.hooks
  }
}
