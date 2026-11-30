// Tests for when mischief mode may act and where the pet stands for each prank.
import { describe, expect, it } from 'vitest'
import { AWAY_S, QUIET_S, mayMischief, planCursor, planWindow, type MischiefState } from './mischief'

const ok: MischiefState = { enabled: true, calm: false, atRest: true, free: true, fullscreen: false, watching: false, idleS: 10 }
const areas = [{ x: 0, y: 0, width: 1920, height: 1040 }]
const win = { id: 7, x: 400, y: 200, w: 900, h: 600, z: 0, maximized: false }

describe('mayMischief', () => {
  it('acts only when everything allows it', () => {
    expect(mayMischief(ok)).toBe(true)
    for (const off of [{ enabled: false }, { calm: true }, { atRest: false }, { free: false }, { fullscreen: true }, { watching: true }]) {
      expect(mayMischief({ ...ok, ...off })).toBe(false)
    }
  })

  it('never acts during typing, nor when the user is away', () => {
    expect(mayMischief({ ...ok, idleS: 0 })).toBe(false)
    expect(mayMischief({ ...ok, idleS: QUIET_S - 1 })).toBe(false)
    expect(mayMischief({ ...ok, idleS: AWAY_S })).toBe(false)
  })
})

describe('prank positions', () => {
  it('pulls the cursor towards the side with room', () => {
    expect(planCursor({ x: 500, y: 500 }, 300, areas)?.dir).toBe(1)
    expect(planCursor({ x: 1900, y: 500 }, 300, areas)?.dir).toBe(-1)
    expect(planCursor({ x: 5000, y: 500 }, 300, areas)).toBeNull()
  })

  it('stands on a window edge, skipping maximized and small windows', () => {
    expect(planWindow([win], 300, areas, 0)).toEqual({ id: 7, pet: { x: 250, y: 500 }, dir: -1 })
    expect(planWindow([win], 300, areas, 0.9)?.dir).toBe(1)
    expect(planWindow([{ ...win, maximized: true }, { ...win, w: 100 }], 300, areas, 0)).toBeNull()
    expect(planWindow([{ ...win, x: 0, w: 1920 }], 300, areas, 0)).toBeNull()
  })

  it('moves on to a lower window when the top one has no room on either side', () => {
    const wide = { ...win, id: 1, x: 0, y: 700, w: 1920, h: 340 }
    // The lower window's edge stands clear above the wide one.
    const lower = { ...win, y: 50, h: 600, z: 1 }
    expect(planWindow([wide, lower], 300, areas, 0)).toEqual({ id: 7, pet: { x: 250, y: 350 }, dir: -1 })
  })

  it('never picks a window under a maximized one', () => {
    const full = { id: 1, x: 0, y: 0, w: 1920, h: 1040, z: 0, maximized: true }
    expect(planWindow([full, { ...win, z: 1 }], 300, areas, 0)).toBeNull()
  })

  it('takes the other side when a higher window covers one', () => {
    const cover = { id: 1, x: 100, y: 450, w: 400, h: 400, z: 0, maximized: false }
    // The cover has no usable edge of its own here: it is smaller than the pet.
    expect(planWindow([{ ...cover, w: 299 }, { ...win, z: 1 }], 300, areas, 0)).toEqual({ id: 7, pet: { x: 1150, y: 500 }, dir: 1 })
  })

  it('rejects an edge when a higher window covers only the outer half of the pet', () => {
    const beside = { id: 1, x: 200, y: 450, w: 200, h: 400, z: 0, maximized: false }
    expect(planWindow([beside, { ...win, z: 1 }], 300, areas, 0)?.dir).toBe(1)
  })

  it('ignores lower windows and higher ones that do not reach the pet', () => {
    const below = { ...win, id: 2, x: 0, y: 0, w: 1920, h: 1040, z: 1, maximized: true }
    const clear = { id: 1, x: 100, y: 200, w: 150, h: 600, z: 0, maximized: false }
    expect(planWindow([clear, { ...win, z: 0.5 }, below], 300, areas, 0)).toEqual({ id: 7, pet: { x: 250, y: 500 }, dir: -1 })
  })
})
