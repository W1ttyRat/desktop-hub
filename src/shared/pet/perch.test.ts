import { describe, expect, it } from 'vitest'
import { FAST_PX_S, HOLD_MS, MIN_SPAN, PerchRider, canPerchOn, freeSpans, pickPerch, seatOf, type Area, type WinRect } from './perch'

const area: Area = { x: 0, y: 0, width: 1920, height: 1040 }
const opts = { figureH: 300 }
const win = (id: number, x: number, y: number, w: number, h: number, z: number, maximized = false): WinRect => ({ id, x, y, w, h, z, maximized })

describe('freeSpans', () => {
  it('keeps clear of the corner and the title-bar buttons', () => {
    const w = win(1, 100, 400, 800, 500, 0)
    expect(freeSpans(w, [w])).toEqual([[136, 740]])
  })
  it('cuts out windows above it that cross the edge line', () => {
    const w = win(1, 100, 400, 800, 500, 1)
    const above = win(2, 300, 300, 200, 300, 0)
    expect(freeSpans(w, [above, w])).toEqual([
      [136, 300],
      [500, 740]
    ])
  })
  it('ignores windows below it and windows that do not cross the line', () => {
    const w = win(1, 100, 400, 800, 500, 0)
    const below = win(2, 300, 300, 200, 300, 1)
    const far = win(3, 300, 0, 200, 300, 0)
    expect(freeSpans(w, [w, below, far])).toEqual([[136, 740]])
  })
  it('drops stretches too short to sit on', () => {
    const w = win(1, 100, 400, 800, 500, 1)
    const above = win(2, 100 + 36 + MIN_SPAN - 10, 380, 600, 200, 0)
    expect(freeSpans(w, [above, w]).every(([s, e]) => e - s >= MIN_SPAN)).toBe(true)
  })
  it('is empty when the window is fully covered along the edge', () => {
    const w = win(1, 100, 400, 800, 500, 1)
    expect(freeSpans(w, [win(2, 0, 300, 1920, 400, 0), w])).toEqual([])
  })
})

describe('canPerchOn', () => {
  it('needs room above, a decent width and not maximized', () => {
    expect(canPerchOn(win(1, 100, 400, 800, 500, 0), [area], opts)).toBe(true)
    expect(canPerchOn(win(1, 100, 100, 800, 500, 0), [area], opts)).toBe(false) // 100 < 0.8 * 300
    expect(canPerchOn(win(1, 100, 400, 150, 500, 0), [area], opts)).toBe(false)
    expect(canPerchOn(win(1, 0, 0, 1920, 1040, 0, true), [area], opts)).toBe(false)
  })
  it('works on a second display', () => {
    const second: Area = { x: 1920, y: 0, width: 1280, height: 720 }
    expect(canPerchOn(win(1, 2100, 400, 800, 300, 0), [area, second], opts)).toBe(true)
  })
})

describe('pickPerch / seatOf', () => {
  const wins = [win(1, 100, 400, 800, 500, 0), win(2, 1000, 500, 600, 400, 1)]
  it('picks a spot inside a free span of a usable window', () => {
    const p = pickPerch(wins, [area], opts, 0.9, 0.5)!
    expect(p.id).toBe(2)
    const seat = seatOf(p, wins, [area], opts)!
    expect(seat.y).toBe(500)
    expect(seat.x).toBeGreaterThan(1000)
  })
  it('never picks the avoided window, and returns null when nothing is usable', () => {
    expect(pickPerch(wins, [area], opts, 0, 0, 1)!.id).toBe(2)
    expect(pickPerch([win(1, 0, 0, 1920, 1040, 0, true)], [area], opts, 0, 0)).toBeNull()
  })
  it('seatOf follows the window and fails when the spot is covered or the window is gone', () => {
    const p = { id: 1, offset: 300 }
    expect(seatOf(p, wins, [area], opts)).toEqual({ x: 400, y: 400 })
    const moved = [win(1, 150, 450, 800, 500, 1), win(2, 1000, 500, 600, 400, 0)]
    expect(seatOf(p, moved, [area], opts)).toEqual({ x: 450, y: 450 })
    const covered = [win(3, 380, 300, 100, 300, 0), win(1, 100, 400, 800, 500, 1)]
    expect(seatOf(p, covered, [area], opts)).toBeNull()
    expect(seatOf(p, [wins[1]], [area], opts)).toBeNull()
  })
})

describe('PerchRider', () => {
  const start = (): { rider: PerchRider; w: WinRect } => ({ rider: new PerchRider({ id: 1, offset: 300 }), w: win(1, 100, 400, 800, 500, 0) })
  it('rides along when the window moves slowly', () => {
    const { rider, w } = start()
    expect(rider.update([w], [area], opts, 0)).toEqual({ kind: 'ride', seat: { x: 400, y: 400 }, holding: false })
    const r = rider.update([{ ...w, x: 160, y: 430 }], [area], opts, 250)
    expect(r).toEqual({ kind: 'ride', seat: { x: 460, y: 430 }, holding: false })
  })
  it('holds on while the window moves fast and falls when that lasts', () => {
    const { rider, w } = start()
    rider.update([w], [area], opts, 0)
    const step = Math.ceil((FAST_PX_S * 0.25) + 50) // px per 250 ms, above the fast limit
    let x = w.x
    let res = rider.update([w], [area], opts, 0)
    for (let t = 250; t <= 250 * 6; t += 250) {
      x += step
      res = rider.update([{ ...w, x }], [area], opts, t)
      if (res.kind === 'fall') {
        expect(t).toBeGreaterThan(HOLD_MS)
        expect(res.reason).toBe('moved')
        return
      }
      expect(res).toMatchObject({ kind: 'ride', holding: true })
    }
    throw new Error('never fell')
  })
  it('falls when the window is closed or minimized (gone from the list)', () => {
    const { rider, w } = start()
    rider.update([w], [area], opts, 0)
    expect(rider.update([], [area], opts, 250)).toEqual({ kind: 'fall', reason: 'closed' })
  })
  it('falls when the window is maximized', () => {
    const { rider, w } = start()
    expect(rider.update([{ ...w, maximized: true }], [area], opts, 0)).toEqual({ kind: 'fall', reason: 'maximized' })
  })
  it('moves to another free spot when covered, and falls when none is left', () => {
    const { rider, w } = start()
    const over = win(2, 380, 300, 100, 300, 0)
    const lower = { ...w, z: 1 }
    const r = rider.update([over, lower], [area], opts, 0)
    expect(r.kind).toBe('ride')
    const full = win(3, 0, 300, 1920, 400, 0)
    expect(new PerchRider({ id: 1, offset: 300 }).update([full, lower], [area], opts, 0)).toEqual({ kind: 'fall', reason: 'covered' })
  })
})

describe('pickPerch onlyId', () => {
  it('restricts the choice to one window', () => {
    const wins = [win(1, 100, 400, 800, 500, 0), win(2, 1000, 500, 600, 400, 1)]
    for (const r of [0, 0.5, 0.99]) expect(pickPerch(wins, [area], opts, r, 0.3, undefined, 1)!.id).toBe(1)
    expect(pickPerch(wins, [area], opts, 0, 0, undefined, 99)).toBeNull()
  })
})
