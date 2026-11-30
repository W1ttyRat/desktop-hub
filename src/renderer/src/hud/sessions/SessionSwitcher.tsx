import { useEffect, useMemo, useRef, useState } from 'react'
import { emptyOrg, type SessionOrg } from '@shared/projects/sessionOrg'
import { pathKey } from '@shared/notifications/tasks'
import type { SessionIndexEntry } from '@shared/ipc'
import type { Sessions, TabInfo } from './useSessions'
import { Frame } from '../common/Frame'
import { Splitter } from '../shell/Splitter'
import { buildSwitcher, openTitle, relTime } from './switcherList'
import { NewBranchCheck, useNewBranch } from '../git/NewBranchCheck'

export const TOGGLE_SWITCHER_EVENT = 'hub:toggle-switcher'

interface Props {
  s: Sessions
  tab: TabInfo
  /** Only the visible chat listens for Ctrl+J. */
  visible: boolean
}

const ListIcon = (): React.JSX.Element => (
  <svg width="14" height="14" viewBox="0 0 14 14" aria-hidden fill="none" stroke="currentColor" strokeWidth="1.5">
    <path d="M1 3h12M1 7h12M1 11h12" />
  </svg>
)

/** Sessions popover in the chat status strip: start a new session, jump to an open one or resume a past one. */
export function SessionSwitcher({ s, tab, visible }: Props): React.JSX.Element {
  const [open, setOpen] = useState(false)
  const [query, setQuery] = useState('')
  const [past, setPast] = useState<SessionIndexEntry[]>([])
  const [org, setOrg] = useState<SessionOrg>(emptyOrg)
  const [error, setError] = useState<string | null>(null)
  const button = useRef<HTMLButtonElement>(null)
  const pop = useRef<HTMLDivElement>(null)
  const newBtn = useRef<HTMLButtonElement>(null)

  const mine = s.tabs.filter((t) => pathKey(t.path) === pathKey(tab.path))
  const project = { name: tab.name, path: tab.path }
  const branch = useNewBranch(tab.path, open)

  const close = (refocus: boolean): void => {
    setOpen(false)
    if (refocus) button.current?.focus()
  }

  useEffect(() => {
    if (!visible) return
    const on = (): void => setOpen((o) => !o)
    window.addEventListener(TOGGLE_SWITCHER_EVENT, on)
    return () => window.removeEventListener(TOGGLE_SWITCHER_EVENT, on)
  }, [visible])

  useEffect(() => {
    if (!visible) setOpen(false)
  }, [visible])

  useEffect(() => {
    if (!open) return
    let live = true
    setQuery('')
    setError(null)
    void window.hub.sessions.list(tab.path).then((l) => live && setPast(l)).catch(() => undefined)
    void window.hub.sessionOrg.get(tab.path).then((o) => live && setOrg(o)).catch(() => undefined)
    newBtn.current?.focus()
    const onDown = (e: MouseEvent): void => {
      if (!pop.current?.contains(e.target as Node) && !button.current?.contains(e.target as Node)) setOpen(false)
    }
    window.addEventListener('mousedown', onDown)
    return () => {
      live = false
      window.removeEventListener('mousedown', onDown)
    }
  }, [open, tab.path])

  const list = useMemo(
    () =>
      buildSwitcher({
        tabs: mine.map((t) => {
          const chat = s.chats[t.tabId]
          const first = chat?.items.find((i) => i.kind === 'user')
          return { tabId: t.tabId, sessionId: chat?.sessionId ?? null, title: openTitle(chat?.sessionId ?? null, first?.kind === 'user' ? first.text : undefined, past, org) }
        }),
        activeTabId: tab.tabId,
        past,
        org,
        query
      }),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [s.tabs, s.chats, past, org, query, tab.tabId]
  )

  const run = (op: Promise<void>): void => {
    op.then(
      () => setOpen(false),
      (e: unknown) => setError(e instanceof Error ? e.message : String(e))
    )
  }

  return (
    <div className="switcher">
      <button
        ref={button}
        className="btn small switcher-btn"
        aria-expanded={open}
        aria-haspopup="dialog"
        title="Sessions in this project (Ctrl+J)"
        onClick={() => setOpen((o) => !o)}
      >
        <ListIcon /> Sessions <span className="switcher-count">{mine.length}</span>
      </button>
      {open && (
        <div
          ref={pop}
          className="switcher-pop"
          role="dialog"
          aria-label={`Sessions in ${tab.name}`}
          onKeyDown={(e) => {
            if (e.key === 'Escape') {
              e.stopPropagation()
              close(true)
            }
          }}
        >
          <Frame live padded={false}>
            <div className="frame-in switcher-in">
              <div className="switcher-head">{tab.name}</div>
              <button ref={newBtn} className="btn primary switcher-new" onClick={() => run(s.open(project, undefined, undefined, branch.value))}>
                New session
              </button>
              <NewBranchCheck choice={branch} />
              <input className="search" placeholder="Search sessions" aria-label="Search sessions" value={query} onChange={(e) => setQuery(e.target.value)} />
              {error && <p className="error">{error}</p>}
              <div className="switcher-scroll">
                {list.open.length > 0 && <div className="switcher-label">Open now</div>}
                {list.open.map((t) => (
                  <button
                    key={t.tabId}
                    className={`switcher-row${t.active ? ' active' : ''}`}
                    aria-current={t.active ? 'true' : undefined}
                    onClick={() => (s.setActive(t.tabId), close(false))}
                  >
                    <StatusDot status={s.chats[t.tabId]?.status ?? 'starting'} />
                    <span className="switcher-title">{t.title}</span>
                  </button>
                ))}
                {list.past.length > 0 && <div className="switcher-label">Past sessions</div>}
                {list.past.map((p) => (
                  <button key={p.sessionId} className="switcher-row" onClick={() => run(s.open(project, p.sessionId))}>
                    <span className="switcher-pin" aria-hidden>
                      {p.pinned ? '•' : ''}
                    </span>
                    <span className="switcher-title">{p.title}</span>
                    <span className="dim switcher-time">{relTime(p.lastUsed)}</span>
                  </button>
                ))}
                {list.open.length === 0 && list.past.length === 0 && <p className="dim">{query ? 'Nothing matches.' : 'No past sessions yet.'}</p>}
              </div>
              <Splitter size="switcherH" axis="y" limit label="Height of the session list" />
            </div>
          </Frame>
          <Splitter size="switcherW" axis="x" className="edge-right" label="Width of the sessions popover" />
        </div>
      )}
    </div>
  )
}

function StatusDot({ status }: { status: string }): React.JSX.Element {
  const cls = status === 'running' || status === 'starting' ? 'run' : status === 'error' || status === 'closed' ? 'err' : ''
  return <span className={`dot ${cls}`} aria-hidden />
}
