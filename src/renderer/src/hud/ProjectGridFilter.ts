import type { Project } from '@shared/ipc'

/** Case-insensitive match on name or path; every whitespace-separated term must match. Hidden ones only if asked. */
export function filterProjects(projects: readonly Project[], query: string, showHidden: boolean): Project[] {
  const terms = query.toLowerCase().split(/\s+/).filter(Boolean)
  return projects.filter((p) => {
    if (p.hidden && !showHidden) return false
    const hay = `${p.name}\n${p.path}`.toLowerCase()
    return terms.every((t) => hay.includes(t))
  })
}
