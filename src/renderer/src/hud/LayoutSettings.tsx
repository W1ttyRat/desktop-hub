/** "Layout" part of the Appearance page (phase 56): sides, shown areas, the Home rail and "Reset layout". */
import {
  ALWAYS_SHOWN,
  moveSection,
  setSectionHidden,
  type CollapseKey,
  type HomeSection,
  type Side,
  type SideKey
} from '@shared/shell'
import { resetLayout, updateShell, useShell } from './shellStore'
import { SECTION_LABELS } from './HomeNav'
import { afterHalf, allowDrop, altArrow, dragEnd, dragging, dragStart, refocus } from './dnd'

const SIDES: { key: SideKey; label: string }[] = [
  { key: 'nav', label: 'Home rail' },
  { key: 'aside', label: 'Side panel (mascot)' },
  { key: 'scripts', label: 'Terminal command list' },
  { key: 'drawer', label: 'Background tasks drawer' }
]

const AREAS: { key: CollapseKey; label: string }[] = [
  { key: 'band', label: 'Header band' },
  { key: 'aside', label: 'Side panel' },
  { key: 'scripts', label: 'Terminal command list' }
]

export function LayoutSettings(): React.JSX.Element {
  const shell = useShell()
  const { nav } = shell
  const move = (id: HomeSection, to: number): void => updateShell({ nav: moveSection(nav, id, to) })

  const onDrop = (e: React.DragEvent, index: number): void => {
    const id = dragging('nav') as HomeSection | null
    if (!id) return
    e.preventDefault()
    const from = nav.order.indexOf(id)
    const at = index + (afterHalf(e, 'y') ? 1 : 0)
    move(id, from < at ? at - 1 : at)
    dragEnd()
  }

  return (
    <div className="layout-settings" data-testid="layout-settings">
      <h2 className="panel-title">Layout</h2>
      <p className="dim small">
        Bars between areas and under tall boxes resize them: drag, or focus one and use the arrow keys; double-click resets it.
      </p>
      {SIDES.map((s) => (
        <label key={s.key} className="appearance-row">
          <span>{s.label}</span>
          <select
            className="select"
            data-testid={`side-${s.key}`}
            value={shell.sides[s.key]}
            onChange={(e) => updateShell({ sides: { ...shell.sides, [s.key]: e.target.value as Side } })}
          >
            <option value="left">Left</option>
            <option value="right">Right</option>
          </select>
        </label>
      ))}
      <div className="appearance-row" role="group" aria-label="Shown areas">
        <span>Show</span>
        {AREAS.map((a) => (
          <label key={a.key} className="check-inline">
            <input
              type="checkbox"
              data-testid={`area-${a.key}`}
              checked={!shell.collapsed[a.key]}
              onChange={(e) => updateShell({ collapsed: { ...shell.collapsed, [a.key]: !e.target.checked } })}
            />
            {a.label}
          </label>
        ))}
      </div>

      <h3 className="panel-title small">Home rail sections</h3>
      <p className="dim small">Drag to reorder, or focus a name and press Alt+Up or Alt+Down.</p>
      <ul className="nav-order">
        {nav.order.map((id, i) => (
          <li
            key={id}
            data-testid={`nav-row-${id}`}
            draggable
            onDragStart={(e) => dragStart(e, 'nav', id)}
            onDragEnd={dragEnd}
            onDragOver={(e) => allowDrop(e, 'nav')}
            onDrop={(e) => onDrop(e, i)}
          >
            <label className="check-inline">
              <input
                type="checkbox"
                aria-label={`Show ${SECTION_LABELS[id]}`}
                checked={!nav.hidden.includes(id)}
                disabled={ALWAYS_SHOWN.includes(id)}
                onChange={(e) => updateShell({ nav: setSectionHidden(nav, id, !e.target.checked) })}
              />
            </label>
            <button
              className="link-btn nav-name"
              data-nav-id={id}
              onKeyDown={(e) => {
                const d = altArrow(e, 'y')
                if (!d) return
                e.preventDefault()
                move(id, i + d)
                refocus('data-nav-id', id)
              }}
            >
              {SECTION_LABELS[id]}
            </button>
            <button className="btn small" aria-label={`Move ${SECTION_LABELS[id]} up`} disabled={i === 0} onClick={() => move(id, i - 1)}>
              ↑
            </button>
            <button className="btn small" aria-label={`Move ${SECTION_LABELS[id]} down`} disabled={i === nav.order.length - 1} onClick={() => move(id, i + 1)}>
              ↓
            </button>
          </li>
        ))}
      </ul>

      <div className="row">
        <button className="btn" data-testid="shell-reset" onClick={resetLayout}>
          Reset layout
        </button>
        <span className="dim small">All sizes, sides, the rail and the dashboard and project panels (Ctrl+Shift+9).</span>
      </div>
    </div>
  )
}
