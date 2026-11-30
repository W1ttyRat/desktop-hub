import Store from 'electron-store'
import { DEFAULT_LIST_SETTINGS, type GitActivity, type ProjectListSettings } from '@shared/projects/projectList'

/** Project list prefs. Paths are stored as resolved absolute paths. */
export interface ProjectStore {
  manualFolders: string[]
  pinned: string[]
  hidden: string[]
  /** Sort, filters, inactive threshold and manual order; read through sanitizeListSettings. */
  list: ProjectListSettings
  /** Cached git activity by path key. */
  gitActivity: Record<string, GitActivity>
}

let store: Store<ProjectStore> | null = null

export function projectStore(): Store<ProjectStore> {
  if (!store) {
    const list = { type: 'array', items: { type: 'string' } } as const
    store = new Store<ProjectStore>({
      name: 'projects',
      // A corrupt file resets to defaults instead of breaking the project list.
      clearInvalidConfig: true,
      defaults: { manualFolders: [], pinned: [], hidden: [], list: DEFAULT_LIST_SETTINGS, gitActivity: {} },
      schema: { manualFolders: list, pinned: list, hidden: list, list: { type: 'object' }, gitActivity: { type: 'object' } }
    })
  }
  return store
}
