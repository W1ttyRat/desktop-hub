// Phase 72: plays one prank with the desktop pet: tug the cursor, hide behind a window or nudge it.
import { screen } from 'electron'
import { HIDE_MS, NUDGE_PX, PRANKS, TUG, planCursor, planWindow, type Prank } from '@shared/pet/mischief'
import type { WinRect } from '@shared/pet/perch'
import type { Facing } from '@shared/mascot/pose'
import type { DesktopHost } from '../desktop/host'

type Pt = { x: number; y: number }

export interface PrankStage {
  host: DesktopHost
  size: number
  from: Pt
  wins: readonly WinRect[]
  /** The pet window's native handle, for putting it behind another window. */
  petHandle: number
  zapTo(pos: Pt, done: () => void): boolean
  place(pos: Pt): void
  setOnTop(on: boolean): void
  face(dir: Facing): void
  /** May it still go on? Checked again once the pet has arrived: the user may have started typing. */
  still(): boolean
  later(fn: () => void, ms: number): void
  done(): void
}

const STEP_MS = 30

/** Starts one prank (a random one that fits the screen). False when none could start; then `done` is not called. */
export function playPrank(s: PrankStage, rand: () => number = Math.random): boolean {
  const order = [...PRANKS].sort(() => rand() - 0.5)
  return order.some((p) => start(p, s, rand))
}

function start(prank: Prank, s: PrankStage, rand: () => number): boolean {
  const areas = screen.getAllDisplays().map((d) => d.workArea)
  const goHome = (): void => {
    if (!s.zapTo(s.from, s.done)) {
      s.place(s.from)
      s.done()
    }
  }
  /** Jump to `pos`, run `act` if that is still allowed, otherwise go straight back. */
  const goThen = (pos: Pt, act: () => void): boolean => s.zapTo(pos, () => (s.still() ? act() : goHome()))

  if (prank === 'cursor') {
    const cursor = screen.getCursorScreenPoint()
    const plan = planCursor(cursor, s.size, areas)
    if (!plan) return false
    return goThen(plan.pet, () => {
      s.face(plan.dir)
      const scale = screen.getDisplayNearestPoint(cursor).scaleFactor
      s.host.tug(plan.dir * TUG.dx * scale, TUG.ms)
      // The pet walks off with the cursor.
      const steps = Math.ceil(TUG.ms / STEP_MS)
      for (let i = 1; i <= steps; i++) {
        s.later(() => s.place({ x: plan.pet.x + (plan.dir * TUG.dx * i) / steps, y: plan.pet.y }), i * STEP_MS)
      }
      s.later(goHome, TUG.ms + 900)
    })
  }

  const plan = planWindow(s.wins, s.size, areas, rand())
  if (!plan) return false
  return goThen(plan.pet, () => {
    s.face(plan.dir)
    if (prank === 'nudge') {
      s.later(() => (s.still() ? s.host.nudge(plan.id, NUDGE_PX * plan.dir) : undefined), 500)
      s.later(goHome, 2200)
    } else {
      s.setOnTop(false)
      s.host.behind(s.petHandle, plan.id)
      s.later(() => {
        s.setOnTop(true)
        goHome()
      }, HIDE_MS)
    }
  })
}
