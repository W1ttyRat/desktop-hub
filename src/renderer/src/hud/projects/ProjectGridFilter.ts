import type { Project } from '@shared/ipc'

/** Text search: case-insensitive match on name or path; every whitespace-separated term must match. */
export function filterProjects(projects: readonly Project[], query: string): Project[] {
  const terms = query.toLowerCase().split(/\s+/).filter(Boolean)
  return projects.filter((p) => {
    const hay = `${p.name}\n${p.path}`.toLowerCase()
    return terms.every((t) => hay.includes(t))
  })
}
