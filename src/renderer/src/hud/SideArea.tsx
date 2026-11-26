/** A main area with one adjustable side column (phase 56): width splitter, collapse button, left or right. */
import { updateShell, useShell } from './shellStore'
import { Splitter } from './Splitter'

interface Props {
  /** Which side area: its width, side and collapsed state in the shell layout. */
  area: 'aside' | 'scripts'
  /** Used in the button and splitter names, e.g. "side panel". */
  label: string
  className: string
  side: React.ReactNode
  /** The main column. */
  children: React.ReactNode
}

export function SideArea({ area, label, className, side, children }: Props): React.JSX.Element {
  const shell = useShell()
  const at = shell.sides[area]
  const collapsed = shell.collapsed[area]
  // Keys keep the main column mounted (a terminal must survive a side swap or collapse).
  const main = (
    <div key="main" className="area-main">
      {children}
    </div>
  )
  const column = !collapsed && (
    <div key="side" className="area-side">
      {side}
    </div>
  )
  const bar = !collapsed && <Splitter key="bar" size={area} axis="x" grow={at === 'left' ? 1 : -1} label={`Width of the ${label}`} />
  return (
    <div className={`${className} side-area side-${at}${collapsed ? ' collapsed' : ''}`} data-area={area}>
      <div key="tools" className="area-tools">
        <button
          className="btn small"
          data-testid={`collapse-${area}`}
          aria-expanded={!collapsed}
          onClick={() => updateShell({ collapsed: { ...shell.collapsed, [area]: !collapsed } })}
        >
          {collapsed ? `Show ${label}` : `Hide ${label}`}
        </button>
      </div>
      {at === 'left' ? [column, bar, main] : [main, bar, column]}
    </div>
  )
}
