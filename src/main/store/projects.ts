import Store from 'electron-store'

/** Project list prefs. Paths are stored as resolved absolute paths. */
export interface ProjectStore {
  manualFolders: string[]
  pinned: string[]
  hidden: string[]
}

let store: Store<ProjectStore> | null = null

export function projectStore(): Store<ProjectStore> {
  if (!store) {
    const list = { type: 'array', items: { type: 'string' } } as const
    store = new Store<ProjectStore>({
      name: 'projects',
      // A corrupt file resets to defaults instead of breaking the project list.
      clearInvalidConfig: true,
      defaults: { manualFolders: [], pinned: [], hidden: [] },
      schema: { manualFolders: list, pinned: list, hidden: list }
    })
  }
  return store
}
