import { beforeEach, describe, expect, it } from 'vitest'
import { T } from './director'
import { advance, c, clock, d, ev, setup } from './directorHarness'

beforeEach(setup)

describe('6b interactions', () => {
  it('eye-follow moves the gaze, and poke bumps the poke counter', () => {
    d.pointer(0.5, -0.25, false)
    expect(c.getInputs()).toMatchObject({ lookX: 0.5, lookY: -0.25 })
    d.poke()
    expect(c.getInputs().poke).toBe(1)
  })

  it('drag is worried, release is happy', () => {
    d.dragStart()
    expect(c.getInputs().state).toBe('worried')
    d.dragEnd()
    expect(c.getInputs().state).toBe('happy')
  })

  it('petting (back-and-forth over the mascot) makes it happy; a straight sweep does not', () => {
    for (let i = 0; i < 6; i++) {
      clock.time += 50
      d.pointer(i * 0.1, 0, true)
    }
    expect(c.getInputs().state).toBe('idle')
    for (let i = 0; i < 8; i++) {
      clock.time += 50
      d.pointer(i % 2 === 0 ? 0.3 : -0.3, 0, true)
    }
    expect(c.getInputs().state).toBe('happy')
    advance(T.pettingHold + 10)
    expect(c.getInputs().state).toBe('idle')
  })

  it('does nothing when the toggle is off', () => {
    d.setToggle('interactions', false)
    d.pointer(0.9, 0.9, true)
    d.poke()
    d.dragStart()
    expect(c.getInputs()).toMatchObject({ lookX: 0, poke: 0, state: 'idle' })
  })
})

describe('phase 24 pet mode', () => {
  const said: string[] = []
  beforeEach(() => {
    said.length = 0
    d.speak = (e) => said.push(e)
  })
  const near = { x: 0.1, y: 0, dist: 0.1 }
  const far = { x: 1, y: 0, dist: 3 }

  it('turns the eyes toward the cursor and straightens when tracking stops', () => {
    d.petCursor({ x: 0.5, y: -0.25, dist: 0.6 })
    expect(c.getInputs().lookX).toBe(0.5)
    expect(c.getInputs().lookY).toBe(-0.25)
    d.petCursorGone()
    expect(c.getInputs().lookX).toBe(0)
  })

  it('reacts once per approach, then needs the cursor to go away again; the cooldown also holds', () => {
    d.petCursor(near)
    d.petCursor(near)
    expect(said).toEqual(['hover'])
    advance(100)
    d.petCursor(far)
    d.petCursor(near) // approached again, but the 25 s cooldown has not passed
    expect(said).toEqual(['hover'])
    advance(26_000)
    d.petCursor(far)
    d.petCursor(near)
    expect(said).toEqual(['hover', 'hover'])
  })

  it('calm doubles the cooldown, lively halves it', () => {
    d.setLevel('calm')
    d.petCursor(near)
    advance(30_000)
    d.petCursor(far)
    d.petCursor(near)
    expect(said).toEqual(['hover']) // 30 s < 50 s
    d.setLevel('lively')
    advance(100)
    d.petCursor(far)
    d.petCursor(near)
    expect(said).toEqual(['hover', 'hover']) // 12.5 s cooldown passed
  })

  it('hover has its own toggle and keeps the eyes working', () => {
    d.setToggle('petHover', false)
    d.petCursor(near)
    expect(said).toEqual([])
    expect(c.getInputs().lookX).toBe(0.1)
  })

  it('wakes up when the cursor moves after a long rest, once', () => {
    advance(T.sleepAfter + 10)
    advance(3000) // past the global gap after the "sleepy" bubble
    expect(c.getInputs().state).toBe('sleeping')
    said.length = 0
    d.petCursor(far)
    expect(said).toEqual(['wake'])
    expect(c.getInputs().state).toBe('happy')
    d.petCursor({ ...far, x: 0.9 })
    expect(said).toEqual(['wake'])
  })

  it('cursor movement anywhere keeps it from falling asleep, and wake can be switched off', () => {
    for (let i = 0; i < 5; i++) {
      advance(T.sleepAfter / 2)
      d.petCursor({ ...far, x: 1 - i / 100 })
    }
    expect(said).not.toContain('sleepy')
    d.setToggle('petWake', false)
    advance(T.sleepAfter + 10)
    advance(3000)
    said.length = 0
    d.petCursor(far)
    expect(said).toEqual([])
  })

  it('a click on the pet pokes, honours its toggle and cooldown', () => {
    d.petClicked()
    expect(said).toEqual(['poke'])
    d.setToggle('petClick', false)
    advance(5000)
    d.petClicked()
    expect(said).toEqual(['poke'])
  })

  it('an important event skips the queue behind ordinary chatter', () => {
    d.onSystem({ type: 'notification' })
    d.onSession(ev({ kind: 'permission_request', requestId: 'r', toolName: 'Bash', input: '', canAlwaysAllow: false }))
    expect(said).toEqual(['notification', 'permission'])
  })
})

describe('phase 72 bond and head pats', () => {
  let gains: string[]
  let level: number
  beforeEach(() => {
    gains = []
    level = 0
    d.bond = { add: (g) => void gains.push(g), level: () => level }
  })

  it('reacts to a pat, longer with a closer bond', () => {
    level = 3
    d.headPat()
    expect(c.getInputs()).toMatchObject({ state: 'happy', pat: 1, patLevel: 3 })
    expect(gains).toEqual(['pat'])
    advance(T.pettingHold + 100)
    expect(c.getInputs().state).toBe('happy')
    advance(3 * T.patBonus)
    expect(c.getInputs().state).toBe('idle')
  })

  it('ignores pats while interactions are off', () => {
    d.setToggle('interactions', false)
    d.headPat()
    expect(gains).toEqual([])
  })

  it('counts a finished session, not a failed one', () => {
    d.onSession(ev({ kind: 'result', costUsd: 0, isError: true }))
    d.onSession(ev({ kind: 'result', costUsd: 0, isError: false }))
    expect(gains).toEqual(['session'])
  })

  it('counts a minute together only while awake', () => {
    d.onSession(ev({ kind: 'user', id: '1', text: 'hi' }))
    advance(T.togetherStep)
    d.onSession(ev({ kind: 'status', status: 'closed' }))
    expect(gains).toEqual(['minute'])
    advance(T.togetherStep * 3)
    expect(gains).toEqual(['minute'])
  })
})

describe('phase 73 mini-games', () => {
  const setup = (): { lines: string[]; gains: string[] } => {
    const lines: string[] = []
    const gains: string[] = []
    d.speak = (e) => lines.push(e)
    d.bond = { add: (g) => gains.push(g), level: () => 0 }
    return { lines, gains }
  }

  it('comments on a good move, but not on every one', () => {
    const { lines, gains } = setup()
    d.game('good')
    d.game('good')
    expect(lines).toEqual(['goodmove'])
    expect(c.getInputs().state).toBe('happy')
    expect(gains).toEqual([])
  })

  it('takes the end of a game as the opponent, and only a win adds to the bond', () => {
    const { lines, gains } = setup()
    for (const [result, state] of [['won', 'sad'], ['lost', 'happy'], ['draw', 'thinking']] as const) {
      d.game(result)
      expect(c.getInputs().state).toBe(state)
      advance(T.gameHold + 10)
      expect(c.getInputs().state).toBe('idle')
    }
    expect(lines).toEqual(['gamewon', 'gamelost', 'gamedraw'])
    expect(gains).toEqual(['game'])
  })

  it('stays awake while a game goes on, and keeps quiet with interactions off', () => {
    const { lines, gains } = setup()
    advance(T.sleepAfter + 10)
    d.game('move')
    expect(c.getInputs().state).toBe('idle')
    d.setToggle('interactions', false)
    d.game('won')
    expect(lines.filter((l) => l !== 'sleepy')).toEqual([])
    expect(gains).toContain('game')
  })
})
