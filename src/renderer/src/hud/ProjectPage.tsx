import { useEffect, useState } from 'react'
import { NotesTodo } from './NotesTodo'
import { TerminalScripts } from './TerminalScripts'
import type { GitInfo, Project, SessionIndexEntry } from '@shared/ipc'

type Section = 'sessions' | 'notes' | 'terminal'

const SECTIONS: ReadonlyArray<readonly [Section, string]> = [
  ['sessions', 'Sessions'],
  ['notes', 'Notes / Todo'],
  ['terminal', 'Terminal / Scripts']
]

interface Props {
  project: Project
  onBack: () => void
  onOpenSession: (project: Project, resumeSessionId?: string, draft?: string) => Promise<void>
}

/** Per-project workspace: header, git/last-session dashboard, and sub-sections. */
export function ProjectPage({ project, onBack, onOpenSession }: Props): React.JSX.Element {
  const [git, setGit] = useState<GitInfo | null>(null)
  const [past, setPast] = useState<SessionIndexEntry[] | null>(null)
  const [section, setSection] = useState<Section>('sessions')
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    let live = true
    setGit(null)
    setPast(null)
    window.hub.projects
      .gitInfo(project.path)
      .then((g) => live && setGit(g))
      .catch(() => live && setGit(null))
    window.hub.sessions
      .list(project.path)
      .then((l) => live && setPast(l))
      .catch(() => live && setPast([]))
    return () => {
      live = false
    }
  }, [project.path])

  const open = (resumeId?: string, draft?: string): void => {
    setError(null)
    onOpenSession(project, resumeId, draft).catch((e: unknown) => setError(e instanceof Error ? e.message : String(e)))
  }
  const last = past?.[0]

  return (
    <div className="home project-page">
      <section className="panel">
        <div className="row">
          <button className="btn small" onClick={onBack}>
            ← Projects
          </button>
          <h1 className="panel-title" style={{ margin: 0 }}>
            {project.name}
          </h1>
        </div>
        <p className="project-path dim">{project.path}</p>
        {error && <p className="error">{error}</p>}
        <div className="dash">
          <div className="dash-cell">
            <span className="dim">Branch</span>
            <strong data-testid="git-branch">
              {git === null ? '…' : !git.isRepo ? 'not a git repo' : (git.branch ?? 'detached HEAD')}
            </strong>
            {git?.isRepo && (git.ahead > 0 || git.behind > 0) && (
              <span className="dim">
                ↑{git.ahead} ↓{git.behind}
              </span>
            )}
          </div>
          <div className="dash-cell">
            <span className="dim">Working tree</span>
            <strong data-testid="git-dirty" className={git?.isRepo && git.dirtyCount > 0 ? 'warn' : ''}>
              {git === null ? '…' : !git.isRepo ? '—' : git.dirtyCount === 0 ? 'clean' : `${git.dirtyCount} uncommitted`}
            </strong>
            {git?.lastCommit && (
              <span className="dim" title={git.lastCommit.subject}>
                {git.lastCommit.hash} · {git.lastCommit.subject.slice(0, 40)}
              </span>
            )}
          </div>
          <div className="dash-cell">
            <span className="dim">Last session</span>
            <strong data-testid="last-session">{past === null ? '…' : last ? last.title.slice(0, 48) : 'none yet'}</strong>
            {last && <span className="dim">{new Date(last.lastUsed).toLocaleString()}</span>}
          </div>
        </div>
        <div className="row">
          <button className="btn primary" disabled={project.missing} onClick={() => open()}>
            New session
          </button>
          <button className="btn" disabled={project.missing || !last} onClick={() => last && open(last.sessionId)}>
            Resume last
          </button>
        </div>
      </section>

      <section className="panel">
        <nav className="subtabs" aria-label="Project sections">
          {SECTIONS.map(([id, label]) => (
            <button key={id} className={`tab${section === id ? ' active' : ''}`} onClick={() => setSection(id)}>
              {label}
            </button>
          ))}
        </nav>
        {section === 'sessions' && (
          <ul className="resume-list">
            {past === null && <li className="dim">Loading…</li>}
            {past?.length === 0 && <li className="dim">No earlier sessions here.</li>}
            {past?.map((s) => (
              <li key={s.sessionId}>
                <button className="cmd" onClick={() => open(s.sessionId)}>
                  <strong>{s.title}</strong>
                  <span className="dim cmd-desc">{new Date(s.lastUsed).toLocaleString()}</span>
                </button>
              </li>
            ))}
          </ul>
        )}
        {section === 'notes' && <NotesTodo path={project.path} onStart={(d) => open(undefined, d)} />}
        {section === 'terminal' && <TerminalScripts path={project.path} />}
      </section>
    </div>
  )
}
