import { beforeEach, describe, expect, it } from 'vitest'
import type { SessionEvent, SessionEventBody } from '@shared/ipc'
import type { Task, TaskState } from '@shared/tasks'
import { MascotController } from './MascotController'
import { MascotDirector, T } from './director'

let time = 0
let hour = 12
let c: MascotController
let d: MascotDirector

const ev = (e: SessionEventBody & { tabId?: string }): SessionEvent => ({ tabId: 'a', ...e })
const advance = (ms: number): void => {
  time += ms
  d.tick()
}

beforeEach(() => {
  time = 1_000_000
  hour = 12
  c = new MascotController()
  d = new MascotDirector(c, () => time, () => 0.9, () => hour)
  d.tick()
})

describe('6a Claude activity', () => {
  it('thinks while running, talks while text streams, then goes happy and back to idle', () => {
    d.onSession(ev({ kind: 'status', status: 'running' }))
    expect(c.getInputs().state).toBe('thinking')
    d.onSession(ev({ kind: 'text', id: '1', text: 'hi' }))
    expect(c.getInputs().state).toBe('talking')
    advance(T.talkingGrace + 10)
    expect(c.getInputs().state).toBe('thinking')
    d.onSession(ev({ kind: 'result', costUsd: 0, isError: false }))
    expect(c.getInputs().state).toBe('happy')
    advance(T.happyHold + 10)
    expect(c.getInputs().state).toBe('idle')
  })

  it('is worried while a permission is pending, thinking again once resolved', () => {
    d.onSession(ev({ kind: 'status', status: 'running' }))
    d.onSession(
      ev({ kind: 'permission_request', requestId: 'r', toolName: 'Bash', input: '', canAlwaysAllow: false })
    )
    expect(c.getInputs().state).toBe('worried')
    d.onSession(ev({ kind: 'permission_resolved', requestId: 'r' }))
    expect(c.getInputs().state).toBe('thinking')
  })

  it('is sad on a failed turn and on session error', () => {
    d.onSession(ev({ kind: 'status', status: 'running' }))
    d.onSession(ev({ kind: 'result', costUsd: 0, isError: true, error: 'x' }))
    expect(c.getInputs().state).toBe('sad')
    advance(T.sadHold + 10)
    d.onSession(ev({ kind: 'status', status: 'error', error: 'boom' }))
    expect(c.getInputs().state).toBe('sad')
  })

  it('a busy second tab keeps the mascot busy when the first finishes', () => {
    d.onSession(ev({ kind: 'status', status: 'running', tabId: 'a' }))
    d.onSession(ev({ kind: 'status', status: 'running', tabId: 'b' }))
    d.onSession(ev({ kind: 'result', costUsd: 0, isError: false, tabId: 'a' }))
    expect(c.getInputs().state).toBe('thinking')
  })

  it('ignores sessions when the toggle is off', () => {
    d.setToggle('activity', false)
    d.onSession(ev({ kind: 'status', status: 'running' }))
    expect(c.getInputs().state).toBe('idle')
  })
})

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
      time += 50
      d.pointer(i * 0.1, 0, true)
    }
    expect(c.getInputs().state).toBe('idle')
    for (let i = 0; i < 8; i++) {
      time += 50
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

describe('6c idle life', () => {
  it('blinks on its own, wanders when bored, sleeps, and wakes on activity', () => {
    advance(3000 + 6000)
    expect(c.getInputs().blink).toBeGreaterThan(0)
    advance(T.bored)
    expect(Math.abs(c.getInputs().lookX)).toBeGreaterThan(0)
    advance(T.sleepAfter)
    expect(c.getInputs().state).toBe('sleeping')
    d.poke()
    expect(c.getInputs().state).toBe('thinking')
    advance(T.pokeHold + 10)
    expect(c.getInputs().state).toBe('idle')
  })

  it('stays awake and still when the toggle is off', () => {
    d.setToggle('idle', false)
    const before = c.getInputs().blink
    advance(T.sleepAfter * 2)
    expect(c.getInputs().blink).toBe(before)
    expect(c.getInputs().state).not.toBe('sleeping')
  })

  it('does not wander while Claude is working', () => {
    d.onSession(ev({ kind: 'status', status: 'running' }))
    advance(T.bored * 2)
    expect(c.getInputs()).toMatchObject({ lookX: 0, state: 'thinking' })
  })
})

describe('6d system events', () => {
  it('sleeps sooner at night', () => {
    hour = 2
    advance(T.sleepAfterNight + 10)
    expect(c.getInputs().state).toBe('sleeping')
  })

  it('greets the morning', () => {
    hour = 5
    d.tick()
    hour = 6
    advance(10)
    expect(c.getInputs().state).toBe('happy')
  })

  it('greets happily when a briefing arrives', () => {
    d.onSystem({ type: 'briefing' })
    expect(c.getInputs().state).toBe('happy')
    advance(T.greetHold + 10)
    expect(c.getInputs().state).not.toBe('happy')
  })

  it('reacts to a notification, and is sad offline until back online', () => {
    d.onSystem({ type: 'notification' })
    expect(c.getInputs()).toMatchObject({ state: 'thinking', poke: 1 })
    advance(T.notifyHold + 10)
    d.onSystem({ type: 'online', value: false })
    advance(60_000)
    expect(c.getInputs().state).toBe('sad')
    d.onSystem({ type: 'online', value: true })
    expect(c.getInputs().state).toBe('happy')
  })

  it('ignores events when the toggle is off', () => {
    d.setToggle('system', false)
    d.onSystem({ type: 'notification' })
    expect(c.getInputs().poke).toBe(0)
  })
})

describe('phase 7 speech hooks', () => {
  it('emits speech events from the enabled layers only', () => {
    const said: string[] = []
    d.speak = (e) => said.push(e)
    d.onSession(ev({ kind: 'permission_request', requestId: 'r', toolName: 'Bash', input: '', canAlwaysAllow: false }))
    advance(1000)
    d.onSession(ev({ kind: 'result', costUsd: 0, isError: false }))
    advance(1000)
    d.onSession(ev({ kind: 'result', costUsd: 0, isError: true }))
    advance(3000)
    d.poke()
    advance(3000)
    d.onSystem({ type: 'online', value: false })
    expect(said).toEqual(['permission', 'done', 'error', 'poke', 'offline'])
    d.setToggle('activity', false)
    d.setToggle('interactions', false)
    d.setToggle('system', false)
    d.onSession(ev({ kind: 'result', costUsd: 0, isError: false }))
    d.poke()
    d.onSystem({ type: 'notification' })
    expect(said).toHaveLength(5)
  })

  it('says sleepy once when falling asleep, again only after activity', () => {
    const said: string[] = []
    d.speak = (e) => said.push(e)
    advance(T.sleepAfter + 10)
    advance(1000)
    expect(said).toEqual(['sleepy'])
    d.poke()
    advance(T.sleepAfter + T.pokeHold + 10)
    expect(said.filter((s) => s === 'sleepy')).toHaveLength(2)
  })
})

describe('phase 10 speaking', () => {
  it('talks while speech plays, even when idle, then returns to idle', () => {
    expect(c.getInputs().state).toBe('idle')
    d.setSpeaking(true)
    expect(c.getInputs().state).toBe('talking')
    expect(c.getInputs().isTalking).toBe(true)
    c.dispatch({ type: 'viseme', index: 3 })
    advance(T.talkingGrace * 2)
    expect(c.getInputs().state).toBe('talking')
    expect(c.getInputs().visemeIndex).toBe(3)
    d.setSpeaking(false)
    expect(c.getInputs().state).toBe('idle')
    expect(c.getInputs().visemeIndex).toBe(0)
  })
})

describe('phase 15 cross-project summary', () => {
  const task = (id: string, kind: 'session' | 'script', state: Task['state']): Task => ({
    id, kind, path: `C:\p\${id}`, name: id, state, summary: '', permission: null, since: 0
  })

  it('treats a running script like a busy tab and reacts when it finishes or fails', () => {
    const said: string[] = []
    d.speak = (e) => said.push(e)
    d.onTasks([task('s1', 'script', 'running')])
    expect(c.getInputs().state).toBe('thinking')
    d.onTasks([task('s1', 'script', 'failed')])
    expect(c.getInputs().state).toBe('sad')
    expect(said).toContain('error')
    d.onTasks([task('s1', 'script', 'running')])
    advance(1000)
    d.onTasks([task('s1', 'script', 'done')])
    expect(c.getInputs().state).toBe('happy')
    expect(said).toContain('done')
  })

  it('remarks once when active tasks rise to two or more, across kinds', () => {
    const said: string[] = []
    d.speak = (e) => said.push(e)
    d.onTasks([task('a', 'session', 'running')])
    expect(said).not.toContain('multitask')
    d.onTasks([task('a', 'session', 'running'), task('b', 'script', 'running')])
    d.onTasks([task('a', 'session', 'running'), task('b', 'script', 'waiting')])
    expect(said.filter((x) => x === 'multitask')).toHaveLength(1)
  })

  it('does nothing when the activity layer is off, and forgets scripts that vanished', () => {
    d.setToggle('activity', false)
    d.onTasks([task('s1', 'script', 'running')])
    expect(c.getInputs().state).toBe('idle')
    d.setToggle('activity', true)
    d.onTasks([task('s1', 'script', 'running')])
    d.onTasks([])
    expect(c.getInputs().state).not.toBe('thinking')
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

describe('phase 26 praise + break reminders', () => {
  const MIN = 60_000
  let said: string[]
  beforeEach(() => {
    said = []
    d.speak = (e) => said.push(e)
  })
  /** Activity every minute (a poke), ticking the clock, for `mins` minutes. */
  const work = (mins: number): void => {
    for (let i = 0; i < mins; i++) {
      d.dragStart()
      d.dragEnd()
      advance(MIN)
    }
  }

  it('praise makes the mascot happy and speak, honours its toggle and cooldown', () => {
    expect(d.praise()).toBe(true)
    expect(said).toEqual(['praise'])
    expect(c.getInputs().state).toBe('happy')
    expect(d.praise()).toBe(false) // cooldown
    advance(4000)
    d.setToggle('praise', false)
    expect(d.praise()).toBe(false)
    expect(said).toEqual(['praise'])
  })

  it('suggests a break after ~60 min of continuous activity', () => {
    work(59)
    expect(said).not.toContain('break')
    work(3)
    expect(said.filter((s) => s === 'break')).toHaveLength(1)
    work(30) // not again until another full interval
    expect(said.filter((s) => s === 'break')).toHaveLength(1)
  })

  it('follows the work time setting; switched off never fires', () => {
    d.configureBreaks({ enabled: true, workMinutes: 30, breakMinutes: 5 })
    work(32)
    expect(said).toContain('break')
    d.configureBreaks({ enabled: false, workMinutes: 30, breakMinutes: 5 })
    expect(d.breakState.phase).toBe('none') // switching off drops the open offer
    said.length = 0
    work(70)
    expect(said).not.toContain('break')
  })

  it('never during a permission prompt; fires once it is resolved', () => {
    d.onSession(ev({ kind: 'permission_request', requestId: 'r', toolName: 'Bash', input: '', canAlwaysAllow: false }))
    work(62)
    expect(said).not.toContain('break')
    d.onSession(ev({ kind: 'permission_resolved', requestId: 'r' }))
    d.onSession(ev({ kind: 'result', costUsd: 0, isError: false }))
    advance(3000)
    expect(said).toContain('break')
  })

  it('snooze holds reminders back; "remind me now" overrides it, even when switched off', () => {
    work(40)
    d.snoozeBreaks() // 30 min
    work(25) // 65 min of activity, still snoozed
    expect(said).not.toContain('break')
    work(8)
    expect(said).toContain('break')
    said.length = 0
    d.snoozeBreaks() // snoozes the open offer
    expect(d.breakState.phase).toBe('none')
    d.configureBreaks({ enabled: false, workMinutes: 60, breakMinutes: 5 })
    d.triggerBreak()
    expect(said).toEqual(['break'])
    expect(d.breakState.phase).toBe('offer')
  })

  it('the countdown starts only on request, then announces its end', () => {
    d.configureBreaks({ enabled: true, workMinutes: 60, breakMinutes: 1 })
    d.triggerBreak()
    advance(5 * MIN)
    expect(d.breakState.phase).toBe('offer') // never by itself
    said.length = 0
    d.breakAction('start')
    advance(MIN - 1000)
    expect(d.breakState.phase).toBe('running')
    expect(said).not.toContain('breakover')
    advance(1000)
    expect(d.breakState.phase).toBe('over')
    expect(said).toContain('breakover')
    expect(c.getInputs().state).toBe('happy')
    d.breakAction('dismiss')
    expect(d.breakState.phase).toBe('none')
  })

  it('cancel stops the countdown without an announcement; stray actions are ignored', () => {
    let changes = 0
    d.subscribeBreak(() => changes++)
    d.breakAction('start')
    expect(changes).toBe(0)
    d.triggerBreak()
    d.breakAction('start')
    d.triggerBreak() // ignored while running
    d.breakAction('snooze')
    expect(d.breakState.phase).toBe('running')
    said.length = 0
    d.breakAction('cancel')
    advance(10 * MIN)
    expect(d.breakState.phase).toBe('none')
    expect(said).not.toContain('breakover')
    expect(changes).toBe(3)
  })

  it('a snoozed offer comes back after 30 more minutes of work', () => {
    work(62)
    d.breakAction('snooze')
    said.length = 0
    work(28)
    expect(said).not.toContain('break')
    work(4)
    expect(said).toContain('break')
  })
})

describe('phase 27 remarks', () => {
  it('go through the gate and the roam toggle', () => {
    const said: string[] = []
    d.speak = (e) => said.push(e)
    expect(d.remark('remark')).toBe(true)
    expect(d.remark('remark')).toBe(false) // cooldown
    d.setToggle('roam', false)
    time += 10 * 60_000
    expect(d.remark('remark')).toBe(false)
    expect(said).toEqual(['remark'])
  })
})

describe('phase 70 outside sessions', () => {
  const task = (state: TaskState, requestId?: string): Task => ({
    id: 'outside:s', kind: 'session', outside: true, path: 'C:\p', name: 'p', state, summary: '', since: 0,
    permission: requestId ? { requestId, toolName: 'Bash', label: 'x' } : null
  })

  it('thinks, worries while waiting, then goes happy', () => {
    d.onTasks([task('running')])
    expect(c.getInputs().state).toBe('thinking')
    d.onTasks([task('waiting', 'hook-1')])
    expect(c.getInputs().state).toBe('worried')
    d.onTasks([task('running')])
    expect(c.getInputs().state).toBe('thinking')
    d.onTasks([task('done')])
    expect(c.getInputs().state).toBe('happy')
  })

  it('wakes a sleeping mascot and lets go when the task disappears', () => {
    advance(T.sleepAfter + 10)
    expect(c.getInputs().state).toBe('sleeping')
    d.onTasks([task('running')])
    expect(c.getInputs().state).toBe('thinking')
    d.onTasks([])
    expect(c.getInputs().state).toBe('idle')
  })

  it('leaves the hub sessions to their event stream', () => {
    d.onTasks([{ ...task('running'), outside: undefined }])
    expect(c.getInputs().state).toBe('idle')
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

  it('offers Play only while the break countdown runs', () => {
    let opened = 0
    d.onPlay = () => opened++
    d.breakAction('play')
    d.triggerBreak()
    d.breakAction('play')
    d.breakAction('start')
    d.breakAction('play')
    expect(opened).toBe(1)
    expect(d.breakState.phase).toBe('running')
  })
})
