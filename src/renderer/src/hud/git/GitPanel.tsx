import { useCallback, useEffect, useState } from 'react'
import { Splitter } from '../shell/Splitter'
import { Feat } from '../common/Feat'
import {
  fileLabel, hasUnstaged, isStaged, isUntracked,
  type GitAction, type GitBranch, type GitFile, type GitLogEntry, type GitStash, type GitStatus
} from '@shared/git/git'

type View = 'changes' | 'branches' | 'stash' | 'log'
const VIEWS: ReadonlyArray<readonly [View, string]> = [
  ['changes', 'Changes'],
  ['branches', 'Branches'],
  ['stash', 'Stash'],
  ['log', 'Log']
]

interface Pending {
  text: string
  action: GitAction
}

/** IDE-style git toolbar for one project. Destructive actions ask first; nothing is ever pushed automatically. */
export function GitPanel({ path }: { path: string }): React.JSX.Element {
  const [view, setView] = useState<View>('changes')
  const [status, setStatus] = useState<GitStatus | null>(null)
  const [branches, setBranches] = useState<GitBranch[]>([])
  const [stashes, setStashes] = useState<GitStash[]>([])
  const [log, setLog] = useState<GitLogEntry[]>([])
  const [diff, setDiff] = useState<{ file: string; staged: boolean; text: string } | null>(null)
  const [message, setMessage] = useState('')
  const [newBranch, setNewBranch] = useState('')
  const [stashMsg, setStashMsg] = useState('')
  const [busy, setBusy] = useState<string | null>(null)
  const [notice, setNotice] = useState<{ ok: boolean; text: string } | null>(null)
  const [pending, setPending] = useState<Pending | null>(null)

  const refresh = useCallback(async (): Promise<void> => {
    try {
      const st = await window.hub.git.status(path)
      setStatus(st)
      if (!st.isRepo) return
      const [b, s, l] = await Promise.all([window.hub.git.branches(path), window.hub.git.stashes(path), window.hub.git.log(path)])
      setBranches(b)
      setStashes(s)
      setLog(l)
    } catch (e) {
      setNotice({ ok: false, text: e instanceof Error ? e.message : String(e) })
    }
  }, [path])

  useEffect(() => {
    setDiff(null)
    setNotice(null)
    setPending(null)
    setStatus(null)
    void refresh()
    const offChanged = window.hub.git.onChanged((p) => p === path && void refresh())
    const onFocus = (): void => void refresh() // edits made outside the hub
    window.addEventListener('focus', onFocus)
    return () => {
      offChanged()
      window.removeEventListener('focus', onFocus)
    }
  }, [path, refresh])

  const perform = async (label: string, action: GitAction): Promise<boolean> => {
    setBusy(label)
    setPending(null)
    try {
      const r = await window.hub.git.run(path, action)
      setNotice(r.ok ? { ok: true, text: r.output || `${label}: done` } : { ok: false, text: r.error })
      if (r.ok) setDiff(null)
      return r.ok
    } catch (e) {
      setNotice({ ok: false, text: e instanceof Error ? e.message : String(e) })
      return false
    } finally {
      await refresh() // keep the buttons disabled until the lists are current
      setBusy(null)
    }
  }
  const ask = (text: string, action: GitAction): void => setPending({ text, action })

  const showDiff = async (f: GitFile, staged: boolean): Promise<void> => {
    try {
      setDiff({ file: f.path, staged, text: await window.hub.git.diff(path, f.path, staged) })
    } catch (e) {
      setNotice({ ok: false, text: e instanceof Error ? e.message : String(e) })
    }
  }

  const suggest = async (): Promise<void> => {
    setBusy('Writing message')
    setNotice(null)
    try {
      const r = await window.hub.git.suggestMessage(path)
      if (r.ok) setMessage(r.text)
      else setNotice({ ok: false, text: r.error })
    } finally {
      setBusy(null)
    }
  }

  const commit = async (): Promise<void> => {
    if (await perform('Commit', { type: 'commit', message })) setMessage('')
  }

  if (status === null) return <p className="dim">…</p>
  if (!status.isRepo) return <p className="dim">This folder is not a git repository.</p>

  const staged = status.files.filter(isStaged)
  const unstaged = status.files.filter(hasUnstaged)
  const off = busy !== null

  const fileRow = (f: GitFile, isStagedList: boolean): React.JSX.Element => (
    <li key={`${isStagedList ? 's' : 'u'}:${f.path}`} className="git-file" data-testid="git-file">
      <button className="link" onClick={() => void showDiff(f, isStagedList)} title="Show diff">
        {f.path}
      </button>
      <span className="dim">{isStagedList ? fileLabel({ ...f, worktree: ' ' }) : isUntracked(f) ? 'new' : fileLabel({ ...f, index: ' ' })}</span>
      <span className="git-file-actions">
        {isStagedList ? (
          <button className="btn small" disabled={off} onClick={() => void perform('Unstage', { type: 'unstage', files: [f.path] })}>
            Unstage
          </button>
        ) : (
          <>
            <button className="btn small" disabled={off} onClick={() => void perform('Stage', { type: 'stage', files: [f.path] })}>
              Stage
            </button>
            <button
              className="btn small danger"
              disabled={off}
              onClick={() => ask(`Discard changes to ${f.path}? This cannot be undone.`, { type: 'discard', files: [f.path] })}
            >
              Discard
            </button>
          </>
        )}
      </span>
    </li>
  )

  return (
    <div className="git-panel" data-testid="git-panel">
      <div className="row git-toolbar">
        <strong data-testid="git-panel-branch">{status.branch ?? 'detached HEAD'}</strong>
        {(status.ahead > 0 || status.behind > 0) && (
          <span className="dim">
            ↑{status.ahead} ↓{status.behind}
          </span>
        )}
        <button className="btn small" disabled={off} onClick={() => void perform('Fetch', { type: 'fetch' })}>
          Fetch
        </button>
        <button className="btn small" disabled={off} onClick={() => void perform('Pull', { type: 'pull' })}>
          Pull
        </button>
        <button className="btn small" disabled={off} data-testid="git-push" onClick={() => void perform('Push', { type: 'push', force: false })}>
          Push
        </button>
        <button
          className="btn small danger"
          disabled={off}
          onClick={() => ask('Force push (with lease) to the remote? This can overwrite remote commits.', { type: 'push', force: true })}
        >
          Force push…
        </button>
        {busy && <span className="dim">{busy}…</span>}
      </div>

      {pending && (
        <div className="git-confirm" role="alertdialog" data-testid="git-confirm">
          <span>{pending.text}</span>
          <button className="btn small danger" data-testid="git-confirm-yes" onClick={() => void perform('Confirmed action', pending.action)}>
            Yes, do it
          </button>
          <button className="btn small" onClick={() => setPending(null)}>
            Cancel
          </button>
        </div>
      )}
      {notice && (
        <pre className={`git-notice${notice.ok ? '' : ' error'}`} data-testid="git-notice">
          {notice.text}
        </pre>
      )}

      <nav className="subtabs" aria-label="Git views">
        {VIEWS.map(([id, label]) => (
          <button key={id} className={`tab${view === id ? ' active' : ''}`} onClick={() => setView(id)}>
            {label}
            {id === 'changes' && status.files.length > 0 ? ` (${status.files.length})` : ''}
            {id === 'stash' && stashes.length > 0 ? ` (${stashes.length})` : ''}
          </button>
        ))}
      </nav>

      {view === 'changes' && (
        <div>
          <div className="row">
            <strong>Staged ({staged.length})</strong>
            {staged.length > 0 && (
              <button className="btn small" disabled={off} onClick={() => void perform('Unstage all', { type: 'unstage', files: staged.map((f) => f.path) })}>
                Unstage all
              </button>
            )}
          </div>
          <ul className="git-files" data-testid="git-staged">
            {staged.map((f) => fileRow(f, true))}
          </ul>
          <div className="row">
            <strong>Changes ({unstaged.length})</strong>
            {unstaged.length > 0 && (
              <button className="btn small" disabled={off} onClick={() => void perform('Stage all', { type: 'stage', files: unstaged.map((f) => f.path) })}>
                Stage all
              </button>
            )}
          </div>
          <ul className="git-files" data-testid="git-unstaged">
            {unstaged.map((f) => fileRow(f, false))}
          </ul>
          {diff && (
            <div>
              <div className="dim">
                {diff.file} ({diff.staged ? 'staged' : 'working tree'})
              </div>
              <pre className="git-diff" data-testid="git-diff">
                {diff.text}
              </pre>
              <Splitter size="gitDiff" axis="y" limit label="Height of the diff" />
            </div>
          )}
          <textarea
            className="git-message"
            data-testid="git-message"
            rows={3}
            placeholder="Commit message"
            value={message}
            onChange={(e) => setMessage(e.target.value)}
          />
          <div className="row">
            <button className="btn" data-testid="git-suggest" disabled={off || staged.length === 0} onClick={() => void suggest()}>
              <Feat id="commit-message">Write message with Claude</Feat>
            </button>
            <button className="btn primary" data-testid="git-commit" disabled={off || staged.length === 0 || !message.trim()} onClick={() => void commit()}>
              Commit
            </button>
          </div>
        </div>
      )}

      {view === 'branches' && (
        <div>
          <div className="row">
            <input
              data-testid="git-new-branch"
              placeholder="new-branch-name"
              value={newBranch}
              onChange={(e) => setNewBranch(e.target.value)}
            />
            <button
              className="btn small"
              disabled={off || !newBranch.trim()}
              onClick={() => void perform('Create branch', { type: 'createBranch', name: newBranch.trim() }).then((ok) => ok && setNewBranch(''))}
            >
              Create and switch
            </button>
          </div>
          <ul className="git-files" data-testid="git-branches">
            {branches.map((b) => (
              <li key={`${b.remote ? 'r' : 'l'}:${b.name}`} className="git-file">
                <span>
                  {b.current ? '● ' : ''}
                  {b.name}
                </span>
                <span className="dim">{b.remote ? `remote ${b.upstream}` : (b.upstream ?? 'local')}</span>
                <span className="git-file-actions">
                  {!b.current && (
                    <button className="btn small" disabled={off} onClick={() => void perform('Switch', { type: 'switchBranch', name: b.name })}>
                      Switch
                    </button>
                  )}
                  {!b.current && !b.remote && (
                    <button
                      className="btn small danger"
                      disabled={off}
                      onClick={() => ask(`Delete branch ${b.name}? Unmerged commits on it can be lost.`, { type: 'deleteBranch', name: b.name, force: true })}
                    >
                      Delete
                    </button>
                  )}
                </span>
              </li>
            ))}
          </ul>
        </div>
      )}

      {view === 'stash' && (
        <div>
          <div className="row">
            <input placeholder="stash message (optional)" value={stashMsg} onChange={(e) => setStashMsg(e.target.value)} />
            <button
              className="btn small"
              data-testid="git-stash-push"
              disabled={off || status.files.length === 0}
              onClick={() => void perform('Stash', { type: 'stashPush', message: stashMsg }).then((ok) => ok && setStashMsg(''))}
            >
              Stash changes
            </button>
          </div>
          <ul className="git-files" data-testid="git-stashes">
            {stashes.length === 0 && <li className="dim">No stashes.</li>}
            {stashes.map((s) => (
              <li key={s.ref} className="git-file">
                <span>{s.ref}</span>
                <span className="dim">{s.message}</span>
                <span className="git-file-actions">
                  <button className="btn small" disabled={off} onClick={() => void perform('Pop', { type: 'stashPop', ref: s.ref })}>
                    Pop
                  </button>
                  <button
                    className="btn small danger"
                    disabled={off}
                    onClick={() => ask(`Drop ${s.ref}? The stashed changes are lost.`, { type: 'stashDrop', ref: s.ref })}
                  >
                    Drop
                  </button>
                </span>
              </li>
            ))}
          </ul>
        </div>
      )}

      {view === 'log' && (
        <ul className="git-files" data-testid="git-log">
          {log.length === 0 && <li className="dim">No commits yet.</li>}
          {log.map((c) => (
            <li key={c.hash} className="git-file">
              <span>
                <code>{c.hash}</code> {c.subject}
              </span>
              <span className="dim">
                {c.author} · {new Date(c.time).toLocaleString()}
              </span>
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}
