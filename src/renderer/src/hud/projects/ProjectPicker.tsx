import { useEffect, useMemo, useRef, useState } from 'react'
import { Splitter } from '../shell/Splitter'
import type { Project } from '@shared/ipc'
import { filterPalette, type PaletteItem } from '@shared/ui/palette'

interface Props {
  title: string
  onPick: (p: Project) => void
  onClose: () => void
}

/** Palette-style project chooser (same look, filter and keys as Ctrl+K), e.g. "which project for this scratch item?". */
export function ProjectPicker({ title, onPick, onClose }: Props): React.JSX.Element {
  const [projects, setProjects] = useState<Project[]>([])
  const [query, setQuery] = useState('')
  const [sel, setSel] = useState(0)
  const list = useRef<HTMLUListElement>(null)

  useEffect(() => {
    let live = true
    void window.hub.projects.list().then((all) => live && setProjects(all.filter((p) => !p.hidden && !p.missing)))
    return () => {
      live = false
    }
  }, [])

  const items = useMemo(
    () => projects.map((p): PaletteItem & { p: Project } => ({ id: p.path, group: 'Project', label: p.name, hint: p.path, p })),
    [projects]
  )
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
        aria-label={title}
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
            onPick(shown[at].p)
          }
        }}
      >
        <input
          autoFocus
          className="search palette-input"
          placeholder={title}
          value={query}
          onChange={(e) => {
            setQuery(e.target.value)
            setSel(0)
          }}
        />
        <ul ref={list} className="palette-list">
          {shown.map((it, i) => (
            <li key={it.id} className={i === at ? 'active' : ''} onMouseMove={() => setSel(i)} onClick={() => onPick(it.p)}>
              <span className="tag">Project</span> {it.label} <span className="dim">{it.hint}</span>
            </li>
          ))}
          {shown.length === 0 && <li className="dim">No project matches.</li>}
        </ul>
        <Splitter size="dialog" axis="x" factor={2} className="edge-right" label="Width of the dialog" />
      </div>
    </div>
  )
}
