// Phase 69: the project's Git panel plus its session worktrees: pick the folder to work on, merge or remove.
import { useCallback, useEffect, useState } from 'react'
import type { GitActionResult } from '@shared/git/git'
import type { WorktreeInfo } from '@shared/git/worktree'
import { GitPanel } from './GitPanel'

const SHOWN = 8
const listed = (files: string[]): string =>
  files.slice(0, SHOWN).join(', ') + (files.length > SHOWN ? ` and ${files.length - SHOWN} more` : '')

export function ProjectGit({ path }: { path: string }): React.JSX.Element {
  const [items, setItems] = useState<WorktreeInfo[]>([])
  const [picked, setPicked] = useState<string | null>(null)
  const [removing, setRemoving] = useState<WorktreeInfo | null>(null)
  const [busy, setBusy] = useState(false)
  const [notice, setNotice] = useState<GitActionResult | null>(null)

  const refresh = useCallback(async (): Promise<void> => {
    try {
      setItems((await window.hub.worktrees.info(path)).items)
    } catch {
      setItems([])
    }
  }, [path])

  useEffect(() => {
    void refresh()
    // Commits in a worktree report the worktree's path, so any git change may matter here.
    const off = window.hub.git.onChanged(() => void refresh())
    const onFocus = (): void => void refresh()
    window.addEventListener('focus', onFocus)
    return () => {
      off()
      window.removeEventListener('focus', onFocus)
    }
  }, [refresh])

  const act = async (op: () => Promise<GitActionResult>): Promise<void> => {
    setBusy(true)
    setRemoving(null)
    try {
      setNotice(await op())
    } catch (e) {
      setNotice({ ok: false, error: e instanceof Error ? e.message : String(e) })
    } finally {
      await refresh()
      setBusy(false)
    }
  }
  const remove = (w: WorktreeInfo, force: boolean): void => void act(() => window.hub.worktrees.remove(path, w.path, force))
  /** Looks again first: ignored files appear without any git change, so the listed row may be out of date. */
  const askRemove = async (w: WorktreeInfo): Promise<void> => {
    setBusy(true)
    setRemoving(null)
    try {
      const fresh = (await window.hub.worktrees.info(path)).items.find((x) => x.path === w.path)
      if (!fresh) await refresh()
      else if (fresh.dirty > 0 || fresh.ignored.length > 0) setRemoving(fresh)
      else return remove(fresh, false)
    } catch (e) {
      setNotice({ ok: false, error: e instanceof Error ? e.message : String(e) })
    }
    setBusy(false)
  }
  const selected = items.find((w) => w.path === picked)

  return (
    <>
      {items.length > 0 && (
        <div data-testid="worktrees">
          <strong>Worktrees ({items.length})</strong>
          <ul className="git-files">
            {items.map((w) => (
              <li key={w.path} className="git-file" data-testid="worktree-row" title={w.path}>
                <span className="chip mono">{w.branch}</span>
                <span className="dim">
                  {w.dirty > 0 ? `${w.dirty} uncommitted` : 'clean'}
                  {w.open && ' · session open'}
                </span>
                <span className="git-file-actions">
                  {w.base && (
                    <button className="btn small" disabled={busy} onClick={() => void act(() => window.hub.worktrees.merge(path, w.path))}>
                      Merge into {w.base}
                    </button>
                  )}
                  <button
                    className="btn small danger"
                    disabled={busy || w.open}
                    title={w.open ? 'Close its session tab first' : undefined}
                    onClick={() => void askRemove(w)}
                  >
                    Remove worktree
                  </button>
                </span>
              </li>
            ))}
          </ul>
          {removing && (
            <div className="git-confirm" role="alertdialog" data-testid="worktree-confirm">
              <span>
                Removing {removing.branch} deletes these for good:
                {removing.dirty > 0 && ` ${removing.dirty} uncommitted file(s).`}
                {removing.ignored.length > 0 && ` Ignored: ${listed(removing.ignored)}.`}
              </span>
              <button className="btn small danger" data-testid="worktree-confirm-yes" onClick={() => remove(removing, removing.dirty > 0)}>
                Yes, remove it
              </button>
              <button className="btn small" onClick={() => setRemoving(null)}>
                Cancel
              </button>
            </div>
          )}
          <label className="row">
            <span className="dim">Show git for</span>
            <select className="search" data-testid="git-folder" value={selected?.path ?? ''} onChange={(e) => setPicked(e.target.value || null)}>
              <option value="">Project folder</option>
              {items.map((w) => (
                <option key={w.path} value={w.path}>
                  {w.branch}
                </option>
              ))}
            </select>
          </label>
        </div>
      )}
      {notice && (
        <pre className={`git-notice${notice.ok ? '' : ' error'}`} data-testid="worktree-notice">
          {notice.ok ? notice.output || 'Done' : notice.error}
        </pre>
      )}
      <GitPanel path={selected?.path ?? path} />
    </>
  )
}
