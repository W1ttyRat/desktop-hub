// The grouped, filtered project list. While the pointer is on the list, background updates do not move cards.
import { useRef, useState } from 'react'
import type { Project } from '@shared/ipc'
import { applyFilters, groupProjects, holdGroups, type ProjectGroups, type ProjectListSettings } from '@shared/projects/projectList'
import { filterProjects } from './ProjectGridFilter'

export interface HeldGroups {
  groups: ProjectGroups
  pointer: { onMouseEnter: () => void; onMouseLeave: () => void }
}

export function useProjectGroups(projects: readonly Project[], query: string, settings: ProjectListSettings): HeldGroups {
  const [pointing, setPointing] = useState(false)
  const last = useRef<{ key: string; groups: ProjectGroups } | null>(null)
  const now = Date.now()
  const fresh = groupProjects(filterProjects(applyFilters(projects, settings, now), query), settings, now)
  // What the user changed themselves (search, settings, pin, hide, folders) applies at once; only activity is held.
  const key = JSON.stringify([query, settings, projects.map((p) => `${p.path}|${p.pinned}|${p.hidden}`).sort()])
  const groups = pointing && last.current?.key === key ? holdGroups(last.current.groups, fresh) : fresh
  last.current = { key, groups }
  return { groups, pointer: { onMouseEnter: () => setPointing(true), onMouseLeave: () => setPointing(false) } }
}
