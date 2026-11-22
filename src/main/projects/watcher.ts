// Watches Documents (depth 0) and the manual folders for folders appearing/disappearing.
// Events only trigger a debounced rescan; the scanner is the source of truth.
import { watch, type FSWatcher } from 'chokidar'

const IGNORED = /[\\/](node_modules|\.git)([\\/]|$)/i

export interface ProjectWatcher {
  close(): Promise<void>
}

export function watchProjectRoots(roots: readonly string[], onChange: () => void, debounceMs = 300): ProjectWatcher {
  let timer: NodeJS.Timeout | null = null
  const fire = (): void => {
    if (timer) clearTimeout(timer)
    timer = setTimeout(onChange, debounceMs)
  }

  const watcher: FSWatcher = watch([...roots], {
    depth: 0,
    ignoreInitial: true,
    followSymlinks: false,
    ignored: (p: string) => IGNORED.test(p)
  })
  watcher.on('addDir', fire)
  watcher.on('unlinkDir', fire)
  // Junctions like "My Music" can emit EPERM; never let that crash main.
  watcher.on('error', (e) => console.warn('[projects] watcher error:', e instanceof Error ? e.message : e))

  return {
    close: async () => {
      if (timer) clearTimeout(timer)
      await watcher.close()
    }
  }
}
