import { beforeEach, describe, expect, it } from 'vitest'
import { T } from './director'
import { advance, c, clock, d, ev, setup } from './directorHarness'

beforeEach(setup)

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
    clock.hour = 2
    advance(T.sleepAfterNight + 10)
    expect(c.getInputs().state).toBe('sleeping')
  })

  it('greets the morning', () => {
    clock.hour = 5
    d.tick()
    clock.hour = 6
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

describe('phase 27 remarks', () => {
  it('go through the gate and the roam toggle', () => {
    const said: string[] = []
    d.speak = (e) => said.push(e)
    expect(d.remark('remark')).toBe(true)
    expect(d.remark('remark')).toBe(false) // cooldown
    d.setToggle('roam', false)
    clock.time += 10 * 60_000
    expect(d.remark('remark')).toBe(false)
    expect(said).toEqual(['remark'])
  })
})
