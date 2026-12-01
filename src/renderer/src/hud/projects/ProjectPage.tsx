import { useEffect, useRef, useState } from 'react'
import { PresetSelect } from '../common/PresetSelect'
import type { PresetId } from '@shared/projects/permissionPresets'
import { NotesTodo } from './NotesTodo'
import { TerminalScripts } from '../terminal/TerminalScripts'
import { SessionList } from '../sessions/SessionList'
import { ProjectGit } from '../git/ProjectGit'
import { NewBranchCheck, useNewBranch } from '../git/NewBranchCheck'
import { emitWatch } from '../../mascot/watchBus'
import { PanelGrid } from '../shell/PanelGrid'
import { ProjectStatsPanel } from '../home/StatsPanels'
import type { PanelDef } from '@shared/ui/layout'
import { displayName, emptyOrg, type SessionOrg } from '@shared/projects/sessionOrg'
import { dayKey, projectWeek, type UsageNumbers } from '@shared/metrics/usage'
import type { GitInfo, Project, SessionIndexEntry } from '@shared/ipc'

const PROJECT_PANELS: PanelDef[] = [
  { id: 'overview', title: 'Overview', x: 0, y: 0, w: 24, h: 16, minW: 8, minH: 10 },
  { id: 'sessions', title: 'Sessions', x: 0, y: 16, w: 12, h: 20, minW: 6, minH: 8 },
  { id: 'git', title: 'Git', x: 12, y: 16, w: 12, h: 20, minW: 8, minH: 10 },
  { id: 'notes', title: 'Notes / Todo', x: 0, y: 36, w: 12, h: 20, minW: 6, minH: 8 },
  { id: 'terminal', title: 'Terminal / Scripts', x: 12, y: 36, w: 12, h: 20, minW: 8, minH: 10 },
  { id: 'stats', title: 'Stats', x: 0, y: 56, w: 24, h: 28, minW: 8, minH: 12 }
]

interface Props {
  project: Project
  onBack: () => void
  onOpenUsage: () => void
  onOpenSession: (project: Project, resumeSessionId?: string, draft?: string, newBranch?: boolean) => Promise<void>
}

/** Per-project workspace: header, git/last-session dashboard, and sub-sections. */
export function ProjectPage({ project, onBack, onOpenSession, onOpenUsage }: Props): React.JSX.Element {
  const [git, setGit] = useState<GitInfo | null>(null)
  const [past, setPast] = useState<SessionIndexEntry[] | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [org, setOrg] = useState<SessionOrg>(emptyOrg)
  const [week, setWeek] = useState<UsageNumbers | null>(null)
  const [preset, setPreset] = useState<PresetId | null>(null)
  const branch = useNewBranch(project.path, true)
  // The page is reused between projects: late replies check which one is shown now.
  const shownPath = useRef(project.path)
  shownPath.current = project.path

  useEffect(() => {
    let live = true
    const load = (): void => {
      void window.hub.usage.get().then((u) => live && setWeek(projectWeek(u.entries, project.path, dayKey(Date.now())))).catch(() => undefined)
    }
    load()
    const off = window.hub.usage.onChanged(load)
    return () => {
      live = false
      off()
    }
  }, [project.path])

  useEffect(() => {
    let live = true
    const reload = (p: string): void => {
      if (p === project.path) void window.hub.projects.gitInfo(project.path).then((g) => live && setGit(g)).catch(() => undefined)
    }
    const off = window.hub.git.onChanged(reload)
    setGit(null)
    setPast(null)
    setOrg(emptyOrg())
    setPreset(null)
    window.hub.sessions
      .projectPreset(project.path)
      .then((p) => live && setPreset(p))
      .catch(() => undefined)
    window.hub.sessionOrg
      .get(project.path)
      .then((o) => live && setOrg(o))
      .catch(() => undefined)
    window.hub.projects
      .gitInfo(project.path)
      .then((g) => {
        if (!live) return
        setGit(g)
        if (g.isRepo) emitWatch({ type: 'git', projectPath: project.path, dirty: g.dirtyCount })
      })
      .catch(() => live && setGit(null))
    window.hub.sessions
      .list(project.path)
      .then((l) => live && setPast(l))
      .catch(() => live && setPast([]))
    return () => {
      live = false
      off()
    }
  }, [project.path])

  const open = (resumeId?: string, draft?: string): void => {
    setError(null)
    onOpenSession(project, resumeId, draft, branch.value).catch((e: unknown) => setError(e instanceof Error ? e.message : String(e)))
  }
  const last = past?.[0]

  const panel = (id: string): React.ReactNode => {
    if (id === 'sessions') return <SessionList path={project.path} past={past} onOpen={(rid) => open(rid)} onOrg={setOrg} />
    if (id === 'git') return <ProjectGit key={project.path} path={project.path} />
    if (id === 'notes') return <NotesTodo path={project.path} onStart={(d) => open(undefined, d)} />
    if (id === 'terminal') return <TerminalScripts path={project.path} />
    if (id === 'stats') return <ProjectStatsPanel path={project.path} />
    return (
      <div>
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
            <span className="dim">Usage this week</span>
            <strong data-testid="week-usage">{week === null ? '…' : `$${week.costUsd.toFixed(2)}`}</strong>
            <button className="btn small" data-testid="open-usage" onClick={onOpenUsage}>
              Open usage
            </button>
          </div>
          <div className="dash-cell">
            <span className="dim">Last session</span>
            <strong data-testid="last-session">{past === null ? '…' : last ? displayName(last, org).slice(0, 48) : 'none yet'}</strong>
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
          <NewBranchCheck choice={branch} showDefault />
          <label className="row">
            <span className="dim">Permissions</span>
            <PresetSelect
              value={preset}
              disabled={preset === null}
              onPick={(p) => {
                setError(null)
                const path = project.path
                const shown = (): boolean => shownPath.current === path
                window.hub.sessions
                  .setProjectPreset(path, p)
                  .then(() => shown() && setPreset(p))
                  .catch((e: unknown) => shown() && setError(e instanceof Error ? e.message : String(e)))
              }}
            />
          </label>
        </div>
      </div>
    )
  }

  return (
    <div className="project-page">
      <PanelGrid page="project" defs={PROJECT_PANELS} render={panel} />
    </div>
  )
}
