import { useEffect, useState } from 'react'
import type { Project } from '@shared/ipc'
import {
  DEFAULT_LIST_SETTINGS,
  flattenGroups,
  moveInOrder,
  orderProjects,
  type ProjectListSettings,
  type ProjectSort
} from '@shared/projects/projectList'
import { ProjectGridCard } from './ProjectGridCard'
import { ProjectListControls } from './ProjectListControls'
import { useProjectGroups } from './useProjectGroups'

interface Props {
  onOpenPage: (project: Project) => void
  onOpenSession: (project: Project, resumeSessionId?: string) => Promise<void>
}

export function ProjectGrid({ onOpenSession, onOpenPage }: Props): React.JSX.Element {
  const [projects, setProjects] = useState<Project[] | null>(null)
  const [saved, setSaved] = useState<ProjectListSettings | null>(null)
  const [query, setQuery] = useState('')
  const [error, setError] = useState<string | null>(null)

  const fail = (e: unknown): void => setError(e instanceof Error ? e.message : String(e))

  useEffect(() => {
    const off = window.hub.projects.onChanged(setProjects)
    void window.hub.projects.list().then(setProjects)
    window.hub.projects
      .listSettings()
      .then(setSaved)
      .catch(() => setSaved(DEFAULT_LIST_SETTINGS))
    return off
  }, [])

  const run = (op: Promise<Project[]>): void => {
    setError(null)
    op.then(setProjects).catch(fail)
  }

  const settings = saved ?? DEFAULT_LIST_SETTINGS
  const { groups, pointer } = useProjectGroups(projects ?? [], query, settings)
  const shown = flattenGroups(groups)
  const hiddenCount = projects?.filter((p) => p.hidden).length ?? 0
  // Search and the Inactive chip always show what they found, collapsed or not.
  const forceOpen = query.trim() !== '' || settings.activity === 'inactive'
  const open = forceOpen || !settings.inactiveCollapsed

  const change = (patch: Partial<ProjectListSettings>): void => {
    const next = { ...settings, ...patch }
    setSaved(next)
    window.hub.projects.setListSettings(next).catch(fail)
  }

  /** Every project path in the order a manual sort would show now, filtered-out ones included. */
  const fullOrder = (s: ProjectListSettings): string[] => orderProjects(projects ?? [], s, Date.now()).map((p) => p.path)

  // The first switch to manual starts from what is on screen, so no card moves.
  const sort = (next: ProjectSort): void =>
    change(
      next === 'manual' && settings.manualOrder.length === 0
        ? { sort: next, manualOrder: fullOrder(settings) }
        : { sort: next }
    )

  const move = (id: string, target: string, after: boolean): void =>
    change({ manualOrder: moveInOrder(fullOrder(settings), id, target, after) })

  const card = (p: Project, group: Project[]): React.JSX.Element => (
    <ProjectGridCard
      key={p.path}
      project={p}
      cards={settings.cards}
      reorder={
        settings.sort === 'manual'
          ? {
              // Cards only reorder inside their own group: pinned and inactive keep their places.
              onDrop: (id, after) => group.some((x) => x.path === id) && move(id, p.path, after),
              onStep: (step) => {
                const target = group[group.findIndex((x) => x.path === p.path) + step]
                if (target) move(p.path, target.path, step > 0)
              }
            }
          : undefined
      }
      onPage={() => onOpenPage(p)}
      onPin={(on) => run(window.hub.projects.setPinned(p.path, on))}
      onHide={(on) => run(window.hub.projects.setHidden(p.path, on))}
      onRemove={() => run(window.hub.projects.removeManual(p.path))}
      onOpen={(resumeId) => {
        setError(null)
        onOpenSession(p, resumeId).catch(fail)
      }}
    />
  )

  const loading = projects === null || saved === null

  return (
    <section className="panel projects">
      <div className="projects-bar">
        <h1 className="panel-title">Projects {projects && <span className="dim">· {shown.length}</span>}</h1>
        <input
          className="search"
          type="search"
          placeholder="Search projects…"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
        />
        <button className="btn" onClick={() => run(window.hub.projects.addManual())}>
          + Add folder
        </button>
      </div>
      {!loading && <ProjectListControls settings={settings} hiddenCount={hiddenCount} onChange={change} onSort={sort} />}
      {error && <p className="error">{error}</p>}
      {loading ? (
        <p className="dim">Scanning…</p>
      ) : shown.length === 0 ? (
        <p className="dim">No projects match.</p>
      ) : (
        <div className={`project-grid view-${settings.cards.view} size-${settings.cards.size}`} data-testid="project-cards" {...pointer}>
          {groups.pinned.map((p) => card(p, groups.pinned))}
          {groups.active.map((p) => card(p, groups.active))}
          {groups.inactive.length > 0 && (
            <button
              key="inactive-head"
              type="button"
              className="project-group-head"
              data-testid="inactive-group"
              aria-expanded={open}
              disabled={forceOpen}
              onClick={() => change({ inactiveCollapsed: open })}
            >
              {open ? '▾' : '▸'} Inactive <span className="dim">({groups.inactive.length})</span>
            </button>
          )}
          {open && groups.inactive.map((p) => card(p, groups.inactive))}
        </div>
      )}
    </section>
  )
}
