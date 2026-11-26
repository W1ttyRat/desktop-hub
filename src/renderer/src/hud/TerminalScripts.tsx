import { useCallback, useEffect, useState } from 'react'
import { termId, type SavedCommand } from '@shared/terminal'
import { TerminalPane } from './TerminalPane'
import { useTermRuns } from './termRuns'
import { SideArea } from './SideArea'
import { Splitter } from './Splitter'

/** Windows exit code of a process ended by Ctrl+C / a killed pty (STATUS_CONTROL_C_EXIT). */
const CTRL_C_EXIT = -1073741510

type View = { kind: 'shell' } | { kind: 'script'; id: string }

/** Project terminal (interactive shell) + saved commands with run / stop and live output. */
export function TerminalScripts({ path }: { path: string }): React.JSX.Element {
  const [cmds, setCmds] = useState<SavedCommand[] | null>(null)
  const [view, setView] = useState<View>({ kind: 'shell' })
  const [draft, setDraft] = useState({ name: '', command: '', cwd: '' })
  const [error, setError] = useState<string | null>(null)
  const runs = useTermRuns()

  useEffect(() => {
    let live = true
    setCmds(null)
    setView({ kind: 'shell' })
    window.hub.commands.get(path).then((l) => live && setCmds(l))
    return () => {
      live = false
    }
  }, [path])

  const save = (next: SavedCommand[]): void => {
    setCmds(next)
    void window.hub.commands.set(path, next)
  }
  const add = (): void => {
    if (!draft.command.trim()) return
    save([...(cmds ?? []), { id: crypto.randomUUID(), name: draft.name.trim() || draft.command.trim().slice(0, 40), command: draft.command, cwd: draft.cwd.trim() }])
    setDraft({ name: '', command: '', cwd: '' })
  }
  /** Starts the saved command (main reads the command text from its own store), then shows its pane. */
  const run = (id: string): void => {
    setError(null)
    window.hub.terminal
      .open(path, id, 100, 30)
      .then(() => {
        setView({ kind: 'script', id })
        setEpoch((n) => n + 1)
      })
      .catch((e: unknown) => setError(e instanceof Error ? e.message : String(e)))
  }
  const stop = (id: string): void => void window.hub.terminal.kill(termId(path, id))

  /** Attach the pane to an existing pty (live or exited); only the shell is started on demand. */
  const attach = useCallback(
    (commandId: string | null) =>
      async (cols: number, rows: number): Promise<string | null> => {
        try {
          const peek = await window.hub.terminal.peek(termId(path, commandId))
          if (peek) return peek.replay
          if (commandId !== null) return null
          return (await window.hub.terminal.open(path, null, cols, rows)).replay
        } catch (e) {
          setError(e instanceof Error ? e.message : String(e))
          return null
        }
      },
    [path]
  )

  const shellRun = runs.get(termId(path, null))
  const activeId = view.kind === 'shell' ? termId(path, null) : termId(path, view.id)
  // Bump to remount the pane when a script is (re)started from its Run button.
  const [epoch, setEpoch] = useState(0)

  return (
    <div className="term-scripts">
      {error && <p className="error">{error}</p>}
      <SideArea
        area="scripts"
        label="command list"
        className="term-layout"
        side={
            <aside className="scripts">
              <button className={`cmd${view.kind === 'shell' ? ' active' : ''}`} onClick={() => setView({ kind: 'shell' })}>
                <strong>Shell</strong>
                <span className="dim cmd-desc">{shellRun?.running ? 'running' : shellRun ? 'exited' : 'powershell'}</span>
              </button>
              <h3 className="panel-title small">Saved commands</h3>
              {cmds === null && <p className="dim">Loading…</p>}
              {cmds?.length === 0 && <p className="dim">None yet. Add one below.</p>}
              {cmds?.map((c) => {
                const r = runs.get(termId(path, c.id))
                return (
                  <div key={c.id} className={`script${view.kind === 'script' && view.id === c.id ? ' active' : ''}`}>
                    <button className="cmd" title={c.command} onClick={() => setView({ kind: 'script', id: c.id })}>
                      <strong>{c.name}</strong>
                      <span className="dim cmd-desc" data-testid={`state-${c.name}`}>
                        {r?.running ? '● running' : r ? r.exitCode === CTRL_C_EXIT ? 'stopped' : `exited (${r.exitCode ?? '?'})` : 'idle'}
                      </span>
                    </button>
                    <div className="row">
                      {r?.running ? (
                        <button className="btn small danger" onClick={() => stop(c.id)}>
                          Stop
                        </button>
                      ) : (
                        <button className="btn small primary" onClick={() => run(c.id)}>
                          Run
                        </button>
                      )}
                      <button className="btn small" disabled={r?.running} onClick={() => save(cmds.filter((x) => x.id !== c.id))}>
                        Delete
                      </button>
                    </div>
                  </div>
                )
              })}
              <div className="script-form">
                <input placeholder="Name" value={draft.name} onChange={(e) => setDraft({ ...draft, name: e.target.value })} />
                <input
                  placeholder="Command, e.g. npm test"
                  value={draft.command}
                  onChange={(e) => setDraft({ ...draft, command: e.target.value })}
                  onKeyDown={(e) => e.key === 'Enter' && add()}
                />
                <input placeholder="Folder (optional, relative)" value={draft.cwd} onChange={(e) => setDraft({ ...draft, cwd: e.target.value })} />
                <button className="btn small" onClick={add}>
                  Save command
                </button>
              </div>
            </aside>
        }
      >
        <div className="term-main">
          <div className="term-area">
            <TerminalPane
              key={`${activeId}:${epoch}`}
              termId={activeId}
              interactive
              onReady={attach(view.kind === 'shell' ? null : view.id)}
            />
          </div>
          <Splitter size="terminal" axis="y" label="Terminal height" />
        </div>
      </SideArea>
    </div>
  )
}
