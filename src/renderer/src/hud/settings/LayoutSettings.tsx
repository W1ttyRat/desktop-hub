/** "Layout" part of the Appearance page (phase 56): sides, shown areas, the Home rail and "Reset layout". */
import {
  ALWAYS_SHOWN,
  moveSection,
  setSectionHidden,
  type CollapseKey,
  type HomeSection,
  type Side,
  type SideKey
} from '@shared/ui/shell'
import { SectionCard, SelectField, Toggle } from '../../ui/controls'
import { resetLayout, updateShell, useShell } from '../shell/shellStore'
import { SECTION_LABELS } from '../home/HomeNav'
import { afterHalf, allowDrop, altArrow, dragEnd, dragging, dragStart, refocus } from '../shell/dnd'

const SIDES: { key: SideKey; label: string }[] = [
  { key: 'nav', label: 'Home rail' },
  { key: 'scripts', label: 'Terminal command list' },
  { key: 'drawer', label: 'Background tasks drawer' }
]

const AREAS: { key: CollapseKey; label: string }[] = [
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
    <SectionCard title="Layout" sub="Bars between areas and under tall boxes resize them: drag, or focus one and use the arrow keys; double-click resets it.">
      <div className="layout-settings" data-testid="layout-settings">
      {SIDES.map((s) => (
        <SelectField
          key={s.key}
          label={s.label}
          testId={`side-${s.key}`}
          value={shell.sides[s.key]}
          options={[{ value: 'left', label: 'Left' }, { value: 'right', label: 'Right' }]}
          onChange={(v) => updateShell({ sides: { ...shell.sides, [s.key]: v as Side } })}
        />
      ))}
      {AREAS.map((a) => (
        <Toggle
          key={a.key}
          label={`Show ${a.label.toLowerCase()}`}
          testId={`area-${a.key}`}
          checked={!shell.collapsed[a.key]}
          onChange={(v) => updateShell({ collapsed: { ...shell.collapsed, [a.key]: !v } })}
        />
      ))}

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
    </SectionCard>
  )
}
