import { Fragment, useState } from 'react'
import type { CardField, CardPrefs } from '@shared/projects/cardPrefs'
import type { Project, SessionIndexEntry } from '@shared/ipc'
import { displayName, emptyOrg } from '@shared/projects/sessionOrg'
import { useRunningScripts } from '../terminal/termRuns'
import { useProjectTasks } from '../shell/tasksStore'
import { Sparkline } from '../../charts'
import { afterHalf, allowDrop, altArrow, dragEnd, dragStart, dragging, refocus } from '../shell/dnd'
import { cardState, hasActivity } from '../home/homeBrief'
import { useCardInfo } from './useCardInfo'
import { cardBlocks } from './cardBlocks'

interface Props {
  project: Project
  cards: CardPrefs
  onPage: () => void
  onPin: (on: boolean) => void
  onHide: (on: boolean) => void
  onRemove: () => void
  onOpen: (resumeSessionId?: string) => void
  /** Set in manual sort: the card can be dragged, or moved with Alt+arrows. */
  reorder?: {
    onDrop: (draggedPath: string, after: boolean) => void
    onStep: (step: -1 | 1) => void
  }
}

export function ProjectGridCard({ project: p, cards, onPage, onPin, onHide, onRemove, onOpen, reorder }: Props): React.JSX.Element {
  const [past, setPast] = useState<SessionIndexEntry[] | null>(null)
  const running = useRunningScripts(p.path)
  const tasks = useProjectTasks(p.path)
  const sess = (st: string): number => tasks.filter((t) => t.kind === 'session' && t.state === st).length
  const { git, activity, idle } = useCardInfo(p.path, p.missing)
  const state = cardState({ waiting: sess('waiting'), failed: sess('failed'), running: sess('running') + running, idle })
  const cls = ['project-card', p.pinned && 'pinned', p.hidden && 'is-hidden', p.missing && 'missing'].filter(Boolean).join(' ')

  /** Chips that are never optional: running scripts and what is unusual about the folder. */
  const flags = [
    running > 0 && <span key="run" className="chip run" data-testid="running-scripts">{running} script{running === 1 ? '' : 's'} running</span>,
    p.source === 'manual' && <span key="manual" className="chip">manual</span>,
    p.missing && <span key="missing" className="chip danger">missing</span>,
    p.hidden && <span key="hidden" className="chip">hidden</span>
  ].filter(Boolean)

  const toggleResume = (): void => {
    if (past) setPast(null)
    else
      void Promise.all([window.hub.sessions.list(p.path), window.hub.sessionOrg.get(p.path).catch(emptyOrg)]).then(
        ([list, org]) => {
          // Same names and pins as the project page's session list; pinned first, then newest.
          const pins = new Set(org.pinned)
          const named = list.map((e) => ({ ...e, title: displayName(e, org) }))
          setPast([...named.filter((e) => pins.has(e.sessionId)), ...named.filter((e) => !pins.has(e.sessionId))])
        }
      )
  }

  const field = (id: CardField): React.ReactNode => {
    if (id === 'path') return <p className="project-path dim">{p.path}</p>
    if (id === 'idle')
      return (
        <span className={`chip state ${state.kind}`} data-testid="card-state" data-state={state.kind}>
          {state.label}
        </span>
      )
    if (id === 'branch') return git?.branch ? <span className="chip mono" title="Branch">{git.branch}</span> : null
    if (id === 'changes')
      return (
        <>
          {git && git.dirtyCount > 0 && <span className="chip warn">{git.dirtyCount} changed</span>}
          {git && git.ahead > 0 && <span className="chip mono" title="Commits ahead of upstream">+{git.ahead}</span>}
          {git && git.behind > 0 && <span className="chip mono" title="Commits behind upstream">-{git.behind}</span>}
        </>
      )
    if (id === 'activity')
      return activity ? (
        hasActivity(activity) ? (
          <div className="card-spark" data-testid="card-spark">
            <Sparkline points={activity} title="Activity, 7 days" format={(v) => `${v} session${v === 1 ? '' : 's'} and commits`} height={28} />
          </div>
        ) : (
          <p className="dim small card-quiet">No activity in 7 days</p>
        )
      ) : null
    return (
      <>
        {past && (
          <ul className="resume-list">
            {past.length === 0 && <li className="dim">No earlier sessions here.</li>}
            {past.slice(0, 6).map((s) => (
              <li key={s.sessionId}>
                <button className="cmd" onClick={() => onOpen(s.sessionId)}>
                  <strong>{s.title}</strong>
                  <span className="dim cmd-desc">{new Date(s.lastUsed).toLocaleString()}</span>
                </button>
              </li>
            ))}
          </ul>
        )}
        <footer className="project-actions">
          <button className="btn primary" disabled={p.missing} onClick={() => onOpen()}>
            Open session
          </button>
          <button className="btn small" disabled={p.missing} onClick={onPage}>
            Page
          </button>
          <button className="btn small" disabled={p.missing} onClick={toggleResume}>
            Resume…
          </button>
          <button className="btn small" onClick={() => onHide(!p.hidden)}>
            {p.hidden ? 'Unhide' : 'Hide'}
          </button>
          {p.source === 'manual' && (
            <button className="btn small" onClick={onRemove}>
              Remove
            </button>
          )}
        </footer>
      </>
    )
  }

  return (
    <article
      className={reorder ? `${cls} reorder` : cls}
      title={p.path}
      data-project-path={p.path}
      tabIndex={reorder ? 0 : undefined}
      aria-label={reorder ? `${p.name}. Alt and arrow keys move this card.` : undefined}
      draggable={!!reorder}
      onDragStart={(e) => reorder && dragStart(e, 'project', p.path)}
      onDragEnd={dragEnd}
      onDragOver={(e) => reorder && allowDrop(e, 'project')}
      onDrop={(e) => {
        const id = dragging('project')
        if (!reorder || !id) return
        e.preventDefault()
        reorder.onDrop(id, afterHalf(e, cards.view === 'list' ? 'y' : 'x'))
        dragEnd()
      }}
      onKeyDown={(e) => {
        const step = reorder ? altArrow(e, 'x') || altArrow(e, 'y') : 0
        if (!reorder || !step) return
        e.preventDefault()
        reorder.onStep(step)
        refocus('data-project-path', p.path)
      }}
    >
      <header className="project-card-head">
        <span className={`light ${state.kind}`} aria-hidden />
        <h2 className="project-name">
          <button className="link-btn" disabled={p.missing} onClick={onPage} title="Open project page">
            {p.name}
          </button>
        </h2>
        <button
          className={`icon-btn${p.pinned ? ' on' : ''}`}
          aria-label={p.pinned ? 'Unpin' : 'Pin'}
          title={p.pinned ? 'Unpin' : 'Pin to top'}
          onClick={() => onPin(!p.pinned)}
        >
          {p.pinned ? '★' : '☆'}
        </button>
      </header>
      {sess('waiting') > 0 && <span data-testid="card-waiting" hidden />}
      {sess('running') > 0 && <span data-testid="card-session-running" hidden />}
      {cardBlocks(cards.fields, state.kind !== 'idle', flags.length > 0).map((block) =>
        block.kind === 'chips' ? (
          <div key={`chips-${block.fields[0] ?? 'flags'}`} className="project-tags" data-chips={block.fields.join(' ')}>
            {block.fields.map((id) => (
              <Fragment key={id}>{field(id)}</Fragment>
            ))}
            {block.flags && flags}
          </div>
        ) : (
          <Fragment key={block.field}>{field(block.field)}</Fragment>
        )
      )}
    </article>
  )
}
