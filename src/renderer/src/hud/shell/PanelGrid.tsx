import { useCallback, useEffect, useRef, useState } from 'react'
import {
  GRID_COLS,
  NARROW_PX,
  defaultLayout,
  hideItem,
  moveItem,
  resizeItem,
  rowCount,
  sanitizeLayout,
  showItem,
  stackOrder,
  visibleItems,
  type Layout,
  type PanelDef
} from '@shared/ui/layout'
import { LayoutPresets } from './LayoutPresets'
import { LAYOUT_RESET_EVENT } from './shellStore'

const ROW_PX = 14
const GAP = 12

interface Props {
  /** Page id the layout is saved under. */
  page: string
  defs: PanelDef[]
  render: (id: string) => React.ReactNode
}

interface Drag {
  id: string
  kind: 'move' | 'resize'
  sx: number
  sy: number
  base: Layout
  ix: number
  iy: number
  iw: number
  ih: number
}

/** Snap-grid shell: panels can be moved, resized, added and removed in "Edit layout" mode, with named presets; saved per page. */
export function PanelGrid({ page, defs, render }: Props): React.JSX.Element {
  const [layout, setLayout] = useState<Layout>(() => defaultLayout(defs))
  const [loaded, setLoaded] = useState(false)
  const [edit, setEdit] = useState(false)
  const [width, setWidth] = useState(1000)
  const [dragId, setDragId] = useState<string | null>(null)
  const wrap = useRef<HTMLDivElement>(null)
  const drag = useRef<Drag | null>(null)
  const latest = useRef(layout)
  latest.current = layout

  useEffect(() => {
    let live = true
    setLoaded(false)
    window.hub.layout
      .get(page)
      .then((raw) => live && setLayout(sanitizeLayout(raw, defs)))
      .catch(() => undefined)
      .finally(() => live && setLoaded(true))
    return () => {
      live = false
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [page])

  useEffect(() => {
    const onReset = (): void => setLayout(defaultLayout(defs))
    window.addEventListener(LAYOUT_RESET_EVENT, onReset)
    return () => window.removeEventListener(LAYOUT_RESET_EVENT, onReset)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [page])

  useEffect(() => {
    const el = wrap.current
    if (!el) return
    const ro = new ResizeObserver(() => setWidth(el.clientWidth))
    ro.observe(el)
    setWidth(el.clientWidth)
    return () => ro.disconnect()
  }, [])

  const commit = useCallback(
    (l: Layout): void => {
      setLayout(l)
      void window.hub.layout.set(page, l).catch(() => undefined)
    },
    [page]
  )

  const narrow = width < NARROW_PX
  const colW = (width - GAP * (GRID_COLS - 1)) / GRID_COLS
  const stepX = colW + GAP
  const stepY = ROW_PX + GAP

  const start = (e: React.PointerEvent, id: string, kind: 'move' | 'resize'): void => {
    const it = visibleItems(layout).find((i) => i.id === id)
    if (!it || narrow) return
    e.preventDefault()
    e.currentTarget.setPointerCapture(e.pointerId)
    drag.current = { id, kind, sx: e.clientX, sy: e.clientY, base: layout, ix: it.x, iy: it.y, iw: it.w, ih: it.h }
    setDragId(id)
  }
  const onMove = (e: React.PointerEvent): void => {
    const d = drag.current
    if (!d) return
    const dx = Math.round((e.clientX - d.sx) / stepX)
    const dy = Math.round((e.clientY - d.sy) / stepY)
    setLayout(
      d.kind === 'move' ? moveItem(d.base, defs, d.id, d.ix + dx, d.iy + dy) : resizeItem(d.base, defs, d.id, d.iw + dx, d.ih + dy)
    )
  }
  const end = (): void => {
    if (!drag.current) return
    drag.current = null
    setDragId(null)
    commit(latest.current)
  }
  /** Keyboard fallback: arrows move, Shift+arrows resize. */
  const onKey = (e: React.KeyboardEvent, id: string): void => {
    const d: Record<string, [number, number]> = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }
    const v = d[e.key]
    const it = visibleItems(layout).find((i) => i.id === id)
    if (!v || !it || narrow) return
    e.preventDefault()
    commit(e.shiftKey ? resizeItem(layout, defs, id, it.w + v[0], it.h + v[1]) : moveItem(layout, defs, id, it.x + v[0], it.y + v[1]))
  }

  const hiddenDefs = defs.filter((d) => layout.hidden.includes(d.id))
  const title = (id: string): string => defs.find((d) => d.id === id)?.title ?? id

  const bar = (
    <div className={`grid-bar row${edit ? ' editing' : ''}`}>
      <LayoutPresets page={page} edit={edit} layout={layout} onApply={(l) => commit(sanitizeLayout(l, defs))} />
      <button className={`btn small${edit ? ' primary' : ''}`} data-testid="edit-layout" aria-pressed={edit} onClick={() => setEdit(!edit)}>
        {edit ? 'Done' : '⠿ Edit layout'}
      </button>
      {edit && (
        <div className="grid-bar-edit">
          <button
            className="btn small"
            data-testid="reset-layout"
            onClick={() => {
              setLayout(defaultLayout(defs))
              void window.hub.layout.reset(page).catch(() => undefined)
            }}
          >
            Reset this page
          </button>
          {narrow && <span className="dim">Window is narrow: panels are stacked; widen it to move or resize.</span>}
          {hiddenDefs.length > 0 && <span className="dim">Add panel:</span>}
          {hiddenDefs.map((d) => (
            <button key={d.id} className="btn small" data-testid={`show-${d.id}`} onClick={() => commit(showItem(layout, defs, d.id))}>
              + {d.title}
            </button>
          ))}
        </div>
      )}
    </div>
  )

  const frame = (id: string): React.ReactNode =>
    edit ? (
      <>
        <div
          className="grid-handle"
          tabIndex={0}
          role="button"
          aria-label={`Move ${title(id)} (arrow keys; shift + arrows to resize)`}
          data-testid={`handle-${id}`}
          onPointerDown={(e) => start(e, id, 'move')}
          onPointerMove={onMove}
          onPointerUp={end}
          onPointerCancel={end}
          onKeyDown={(e) => onKey(e, id)}
        >
          <span>⠿ {title(id)}</span>
          <button className="btn small" data-testid={`hide-${id}`} onPointerDown={(e) => e.stopPropagation()} onClick={() => commit(hideItem(layout, id))}>
            Hide
          </button>
        </div>
        <div className="grid-content inert">{render(id)}</div>
        {!narrow && (
          <div
            className="grid-resize"
            data-testid={`resize-${id}`}
            onPointerDown={(e) => start(e, id, 'resize')}
            onPointerMove={onMove}
            onPointerUp={end}
            onPointerCancel={end}
          />
        )}
      </>
    ) : (
      <div className="grid-content">{render(id)}</div>
    )

  if (narrow) {
    return (
      <div className="panel-grid narrow" ref={wrap} data-testid="panel-grid">
        {bar}
        {loaded &&
          stackOrder(layout).map((it) => (
            <div key={it.id} className={`grid-item${edit ? ' editing' : ''}`} style={{ minHeight: it.h * stepY - GAP }} data-panel={it.id}>
              {frame(it.id)}
            </div>
          ))}
      </div>
    )
  }

  return (
    <div className="panel-grid" ref={wrap} data-testid="panel-grid">
      {bar}
      <div className="grid-canvas" style={{ height: Math.max(rowCount(layout), 1) * stepY - GAP }}>
        {loaded &&
          visibleItems(layout).map((it) => (
            <div
              key={it.id}
              className={`grid-item${edit ? ' editing' : ''}${dragId === it.id ? ' dragging' : ''}`}
              data-panel={it.id}
              style={{ left: it.x * stepX, top: it.y * stepY, width: it.w * stepX - GAP, height: it.h * stepY - GAP }}
            >
              {frame(it.id)}
            </div>
          ))}
      </div>
    </div>
  )
}
