import { useEffect, useMemo, useState } from 'react'
import type { Project } from '@shared/ipc'
import { ProjectGridCard } from './ProjectGridCard'
import { filterProjects } from './ProjectGridFilter'

interface Props {
  onOpenPage: (project: Project) => void
  onOpenSession: (project: Project, resumeSessionId?: string) => Promise<void>
}

export function ProjectGrid({ onOpenSession, onOpenPage }: Props): React.JSX.Element {
  const [projects, setProjects] = useState<Project[] | null>(null)
  const [query, setQuery] = useState('')
  const [showHidden, setShowHidden] = useState(false)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    const off = window.hub.projects.onChanged(setProjects)
    void window.hub.projects.list().then(setProjects)
    return off
  }, [])

  const run = (op: Promise<Project[]>): void => {
    setError(null)
    op.then(setProjects).catch((e: unknown) => setError(e instanceof Error ? e.message : String(e)))
  }

  const visible = useMemo(() => filterProjects(projects ?? [], query, showHidden), [projects, query, showHidden])
  const hiddenCount = projects?.filter((p) => p.hidden).length ?? 0

  return (
    <section className="panel projects">
      <div className="projects-bar">
        <h1 className="panel-title">Projects {projects && <span className="dim">· {visible.length}</span>}</h1>
        <input
          className="search"
          type="search"
          placeholder="Search projects…"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
        />
        <label className="row check">
          <input type="checkbox" checked={showHidden} onChange={(e) => setShowHidden(e.target.checked)} />
          Show hidden ({hiddenCount})
        </label>
        <button className="btn" onClick={() => run(window.hub.projects.addManual())}>
          + Add folder
        </button>
      </div>
      {error && <p className="error">{error}</p>}
      {projects === null ? (
        <p className="dim">Scanning…</p>
      ) : visible.length === 0 ? (
        <p className="dim">No projects match.</p>
      ) : (
        <div className="project-grid">
          {visible.map((p) => (
            <ProjectGridCard
              key={p.path}
              project={p}
              onPage={() => onOpenPage(p)}
              onPin={(on) => run(window.hub.projects.setPinned(p.path, on))}
              onHide={(on) => run(window.hub.projects.setHidden(p.path, on))}
              onRemove={() => run(window.hub.projects.removeManual(p.path))}
              onOpen={(resumeId) => {
                setError(null)
                onOpenSession(p, resumeId).catch((e: unknown) => setError(e instanceof Error ? e.message : String(e)))
              }}
            />
          ))}
        </div>
      )}
    </section>
  )
}
