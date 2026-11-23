import { describe, expect, it } from 'vitest'
import {
  GRID_COLS,
  clampItem,
  collides,
  compact,
  defaultLayout,
  hideItem,
  moveItem,
  parseSaved,
  resizeItem,
  rowCount,
  sanitizeLayout,
  showItem,
  stackOrder,
  visibleItems,
  type Layout,
  type PanelDef
} from './layout'

const defs: PanelDef[] = [
  { id: 'a', title: 'A', x: 0, y: 0, w: 6, h: 4, minW: 3, minH: 2 },
  { id: 'b', title: 'B', x: 6, y: 0, w: 6, h: 4, minW: 3, minH: 2 },
  { id: 'c', title: 'C', x: 0, y: 4, w: 12, h: 5, minW: 4, minH: 3 }
]

const noOverlap = (l: Layout): boolean => {
  const v = visibleItems(l)
  return v.every((a) => v.every((b) => !collides(a, b)))
}

describe('layout model', () => {
  it('clamps to min size and to the grid', () => {
    const c = clampItem({ id: 'a', x: 11, y: -3, w: 1, h: 0 }, defs[0])
    expect(c).toEqual({ id: 'a', x: 9, y: 0, w: 3, h: 2 })
    expect(clampItem({ id: 'a', x: 0, y: 0, w: 99, h: 3 }, defs[0]).w).toBe(GRID_COLS)
  })

  it('detects collisions, not touching edges, not itself', () => {
    const a = { id: 'a', x: 0, y: 0, w: 4, h: 4 }
    expect(collides(a, { id: 'b', x: 3, y: 3, w: 4, h: 4 })).toBe(true)
    expect(collides(a, { id: 'b', x: 4, y: 0, w: 4, h: 4 })).toBe(false)
    expect(collides(a, a)).toBe(false)
  })

  it('default layout has no overlaps', () => {
    expect(noOverlap(defaultLayout(defs))).toBe(true)
  })

  it('compact lifts floating items up and resolves overlaps', () => {
    const out = compact([
      { id: 'a', x: 0, y: 10, w: 6, h: 3 },
      { id: 'b', x: 0, y: 11, w: 6, h: 3 }
    ])
    expect(out.find((i) => i.id === 'a')?.y).toBe(0)
    expect(out.find((i) => i.id === 'b')?.y).toBe(3)
  })

  it('moving onto another panel pushes it out of the way', () => {
    const l = defaultLayout(defs)
    const m = moveItem(l, defs, 'b', 0, 0)
    expect(noOverlap(m)).toBe(true)
    expect(m.items.find((i) => i.id === 'b')).toMatchObject({ x: 0, y: 0 })
    expect(m.items.find((i) => i.id === 'a')!.y).toBeGreaterThanOrEqual(4)
  })

  it('moving past the right edge is clamped', () => {
    const m = moveItem(defaultLayout(defs), defs, 'a', 20, 0)
    const a = m.items.find((i) => i.id === 'a')!
    expect(a.x + a.w).toBeLessThanOrEqual(GRID_COLS)
  })

  it('resize respects the minimum and pushes others down', () => {
    const l = defaultLayout(defs)
    const small = resizeItem(l, defs, 'a', 1, 1)
    expect(small.items.find((i) => i.id === 'a')).toMatchObject({ w: 3, h: 2 })
    const big = resizeItem(l, defs, 'a', 12, 6)
    expect(noOverlap(big)).toBe(true)
    expect(big.items.find((i) => i.id === 'b')!.y).toBeGreaterThanOrEqual(6)
  })

  it('hide removes space, show returns the panel at the bottom', () => {
    const l = hideItem(defaultLayout(defs), 'a')
    expect(visibleItems(l).map((i) => i.id)).toEqual(['b', 'c'])
    expect(l.hidden).toEqual(['a'])
    const back = showItem(l, defs, 'a')
    expect(back.hidden).toEqual([])
    expect(noOverlap(back)).toBe(true)
    expect(visibleItems(back).map((i) => i.id).sort()).toEqual(['a', 'b', 'c'])
    expect(rowCount(back)).toBeGreaterThanOrEqual(rowCount(l))
  })

  it('hiding twice and showing a visible panel are no-ops', () => {
    const l = hideItem(defaultLayout(defs), 'a')
    expect(hideItem(l, 'a')).toBe(l)
    expect(showItem(defaultLayout(defs), defs, 'a').hidden).toEqual([])
  })

  it('stack order follows reading order', () => {
    const l = moveItem(defaultLayout(defs), defs, 'b', 0, 0)
    expect(stackOrder(l).map((i) => i.id)).toEqual(['b', 'a', 'c'])
  })
})

describe('sanitizeLayout (migration)', () => {
  it('garbage gives the default layout', () => {
    expect(sanitizeLayout(null, defs)).toEqual(defaultLayout(defs))
    expect(sanitizeLayout({ items: 3 }, defs)).toEqual(defaultLayout(defs))
  })

  it('drops unknown panels, adds new ones, clamps, dedupes', () => {
    const saved = {
      v: 1,
      items: [
        { id: 'a', x: 0, y: 0, w: 1, h: 1 },
        { id: 'a', x: 5, y: 5, w: 6, h: 6 },
        { id: 'old', x: 0, y: 0, w: 4, h: 4 },
        { id: 'b', x: 'x', y: 0, w: 4, h: 4 }
      ],
      hidden: ['old', 'c']
    }
    const l = sanitizeLayout(saved, defs)
    expect(l.items.map((i) => i.id).sort()).toEqual(['a', 'b', 'c'])
    expect(l.items.find((i) => i.id === 'a')).toMatchObject({ w: 3, h: 2 })
    expect(l.hidden).toEqual(['c'])
    expect(noOverlap(l)).toBe(true)
  })

  it('round-trips a valid layout', () => {
    const l = moveItem(defaultLayout(defs), defs, 'c', 0, 0)
    expect(sanitizeLayout(JSON.parse(JSON.stringify(l)), defs)).toEqual(l)
  })

  it('parseSaved checks shape', () => {
    expect(parseSaved('x')).toBeNull()
    expect(parseSaved({ items: [{ id: 'a', x: 1 }] })).toBeNull()
    expect(parseSaved({ items: [{ id: 'a', x: 0, y: 0, w: 3, h: 3 }], hidden: ['a', 4] })).toEqual({
      v: 1,
      items: [{ id: 'a', x: 0, y: 0, w: 3, h: 3 }],
      hidden: ['a']
    })
  })
})
