import { useEffect, useMemo, useRef, useState } from 'react'
import { Splitter } from './Splitter'
import { THEMES, type Project, type ThemeId } from '@shared/ipc'
import type { MascotToggles } from '@shared/mascot/mascot'
import { filterPalette, type PaletteItem } from '@shared/ui/palette'
import { THEME_LABELS } from '../../theme/themes'
import { mascotDirector } from '../../mascot/director'
import { saveToggle } from '../../mascot/useMascotHost'
import { paletteChip } from './paletteChip'

interface Item extends PaletteItem {
  run: () => void
}

const TOGGLE_LABELS: [keyof MascotToggles, string][] = [
  ['activity', 'Claude activity'],
  ['interactions', 'interactions'],
  ['idle', 'idle life'],
  ['system', 'system events'],
  ['petHover', 'pet hover'],
  ['petClick', 'pet click'],
  ['petWake', 'pet wake-up']
]

interface Props {
  onClose: () => void
  onHome: () => void
  onPage: (p: Project) => void
  onSession: (p: { name: string; path: string }) => Promise<void>
  /** The project of the open chat tab, if one is showing. */
  activeProject: { name: string; path: string } | null
  /** Toggle the Sessions popover of the open chat. */
  onSwitcher: () => void
  /** Toggle the terminal drawer of the open chat. */
  onTerminal: () => void
  /** Open a new in-app browser tab. */
  onBrowser: () => void
  onTheme: (t: ThemeId) => void
  /** Open the project page after a script was started, so its output is one click away. */
  onScriptStarted: (p: Project) => void
}

/** Ctrl+K palette: projects, sessions, themes, mascot reaction groups and saved scripts. */
export function CommandPalette({ onClose, onHome, onPage, onSession, activeProject, onSwitcher, onTerminal, onBrowser, onTheme, onScriptStarted }: Props): React.JSX.Element {
  const [query, setQuery] = useState('')
  const [sel, setSel] = useState(0)
  const [projects, setProjects] = useState<Project[]>([])
  const [scripts, setScripts] = useState<Item[]>([])
  const [error, setError] = useState<string | null>(null)
  const [, bump] = useState(0)
  const list = useRef<HTMLUListElement>(null)

  const fail = (e: unknown): void => setError(e instanceof Error ? e.message : String(e))

  useEffect(() => {
    let live = true
    void window.hub.projects.list().then(async (all) => {
      const vis = all.filter((p) => !p.hidden && !p.missing)
      if (!live) return
      setProjects(vis)
      const per = await Promise.all(vis.map((p) => window.hub.commands.get(p.path).catch(() => [])))
      if (!live) return
      setScripts(
        vis.flatMap((p, i) =>
          per[i].map(
            (c): Item => ({
              id: `script:${p.path}:${c.id}`,
              group: 'Script',
              label: `${p.name}: ${c.name}`,
              hint: c.command,
              run: () => {
                window.hub.terminal
                  .open(p.path, c.id, 100, 30)
                  .then(() => {
                    onScriptStarted(p)
                    onClose()
                  })
                  .catch(fail)
              }
            })
          )
        )
      )
    })
    return () => {
      live = false
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  const items = useMemo<Item[]>(() => {
    const out: Item[] = [
      { id: 'home', group: 'Go', label: 'Home', run: () => (onHome(), onClose()) },
      { id: 'browser', group: 'Go', label: 'Open browser', run: () => (onBrowser(), onClose()) },
      { id: 'praise', group: 'Mascot', label: 'Praise the mascot', run: () => (mascotDirector.praise(), onClose()) },
      { id: 'break-snooze', group: 'Mascot', label: 'Snooze break reminders (30 min)', run: () => (mascotDirector.breaks.snooze(), onClose()) }
    ]
    for (const p of projects) {
      out.push({ id: `page:${p.path}`, group: 'Project', label: p.name, hint: p.path, run: () => (onPage(p), onClose()) })
    }
    if (activeProject) {
      out.push({ id: 'session:new-here', group: 'Session', label: `New session in ${activeProject.name}`, hint: 'Ctrl+N', run: () => void onSession(activeProject).then(onClose, fail) })
      out.push({ id: 'session:switch', group: 'Session', label: `Sessions in ${activeProject.name}`, hint: 'Ctrl+J', run: () => (onClose(), setTimeout(onSwitcher, 0)) })
      out.push({ id: 'session:terminal', group: 'Session', label: `Toggle terminal in ${activeProject.name}`, hint: 'Ctrl+`', run: () => (onClose(), setTimeout(onTerminal, 0)) })
    }
    for (const p of projects) {
      out.push({
        id: `session:${p.path}`,
        group: 'Session',
        label: `Open Claude session: ${p.name}`,
        hint: p.path,
        run: () => void onSession(p).then(onClose, fail)
      })
    }
    out.push({
      id: 'quick',
      group: 'Go',
      label: 'Quick prompt (send a task to a project)',
      run: () => {
        window.hub.quick.open()
        onClose()
      }
    })
    for (const t of THEMES) {
      out.push({ id: `theme:${t}`, group: 'Theme', label: `Theme: ${THEME_LABELS[t]}`, run: () => (onTheme(t), onClose()) })
    }
    for (const [k, name] of TOGGLE_LABELS) {
      const on = mascotDirector.toggles[k]
      out.push({
        id: `toggle:${k}`,
        group: 'Mascot',
        label: `Mascot ${name}: ${on ? 'on → turn off' : 'off → turn on'}`,
        run: () => {
          saveToggle(k, !on)
          onClose()
        }
      })
    }
    return [...out, ...scripts]
    // `bump` is not read; toggles are read at render time, so re-evaluate on every open.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [projects, scripts])

  const shown = useMemo(() => filterPalette(items, query), [items, query])
  const at = Math.min(sel, Math.max(0, shown.length - 1))

  useEffect(() => {
    list.current?.children[at]?.scrollIntoView({ block: 'nearest' })
  }, [at])

  return (
    <div className="palette-backdrop" onMouseDown={onClose}>
      <div
        className="palette"
        role="dialog"
        aria-label="Command palette"
        onMouseDown={(e) => e.stopPropagation()}
        onKeyDown={(e) => {
          if (e.key === 'Escape') onClose()
          else if (e.key === 'ArrowDown') {
            e.preventDefault()
            setSel(Math.min(at + 1, shown.length - 1))
          } else if (e.key === 'ArrowUp') {
            e.preventDefault()
            setSel(Math.max(at - 1, 0))
          } else if (e.key === 'Enter' && shown[at]) {
            e.preventDefault()
            shown[at].run()
            bump((n) => n + 1)
          }
        }}
      >
        <div className="palette-prompt">
          <span className="prompt-glyph" aria-hidden>&gt;</span>
          <input
            autoFocus
            className="search palette-input"
            placeholder="Jump to a project, open a session, switch theme, run a script…"
            value={query}
            onChange={(e) => {
              setQuery(e.target.value)
              setSel(0)
            }}
          />
        </div>
        <ul ref={list} className="palette-list">
          {shown.map((it, i) => (
            <li
              key={it.id}
              className={i === at ? 'active' : ''}
              onMouseMove={() => setSel(i)}
              onClick={() => {
                it.run()
                bump((n) => n + 1)
              }}
            >
              <span className={`chip type ${paletteChip(it.group)}`}>{paletteChip(it.group)}</span> {it.label}
            </li>
          ))}
          {shown.length === 0 && <li className="dim">Nothing matches.</li>}
        </ul>
        {error && <p className="error">{error}</p>}
        <Splitter size="dialog" axis="x" factor={2} className="edge-right" label="Width of the dialog" />
      </div>
    </div>
  )
}
