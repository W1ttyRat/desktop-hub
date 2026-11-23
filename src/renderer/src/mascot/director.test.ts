import { beforeEach, describe, expect, it } from 'vitest'
import type { SessionEvent, SessionEventBody } from '@shared/ipc'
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
    d.onSession(ev({ kind: 'result', costUsd: 0, isError: false }))
    d.onSession(ev({ kind: 'result', costUsd: 0, isError: true }))
    d.poke()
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
