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
})
