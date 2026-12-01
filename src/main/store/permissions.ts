import Store from 'electron-store'
import { DEFAULT_PRESET, isPresetId, type PresetId } from '@shared/projects/permissionPresets'
import { pathKey } from '../projects/scanner'
import { dedupeRules, ruleKey, type PermissionRule } from '../claude/permissions'

export interface PermissionStore {
  list(cwd: string): PermissionRule[]
  add(cwd: string, rules: PermissionRule[]): void
  remove(cwd: string, rule: PermissionRule): void
  preset(cwd: string): PresetId
  setPreset(cwd: string, preset: PresetId): void
}

/** Backing storage seam so the logic is testable without electron-store. */
export interface KeyValue {
  get(): Record<string, PermissionRule[]>
  set(v: Record<string, PermissionRule[]>): void
}

export interface PresetValues {
  get(): Record<string, PresetId>
  set(v: Record<string, PresetId>): void
}

export function createPermissionStoreOn(kv: KeyValue, presets: PresetValues): PermissionStore {
  return {
    preset: (cwd) => {
      const p = presets.get()[pathKey(cwd)]
      return isPresetId(p) ? p : DEFAULT_PRESET
    },
    setPreset: (cwd, preset) => presets.set({ ...presets.get(), [pathKey(cwd)]: preset }),
    list: (cwd) => kv.get()[pathKey(cwd)] ?? [],
    add: (cwd, rules) => {
      const all = kv.get()
      const k = pathKey(cwd)
      kv.set({ ...all, [k]: dedupeRules([...(all[k] ?? []), ...rules]) })
    },
    remove: (cwd, rule) => {
      const all = kv.get()
      const k = pathKey(cwd)
      kv.set({ ...all, [k]: (all[k] ?? []).filter((r) => ruleKey(r) !== ruleKey(rule)) })
    }
  }
}

/** Always-allow rules and the preset per project path, kept in the hub's own store, never inside the project's `.claude/`. */
export function createPermissionStore(): PermissionStore {
  const store = new Store<{ rules: Record<string, PermissionRule[]>; presets: Record<string, PresetId> }>({
    name: 'permissions',
    clearInvalidConfig: true,
    defaults: { rules: {}, presets: {} }
  })
  return createPermissionStoreOn(
    { get: () => store.get('rules'), set: (v) => store.set('rules', v) },
    { get: () => store.get('presets'), set: (v) => store.set('presets', v) }
  )
}
