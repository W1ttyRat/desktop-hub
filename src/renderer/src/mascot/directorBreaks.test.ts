import { beforeEach, describe, expect, it } from 'vitest'
import { advance, c, d, ev, setup } from './directorHarness'

beforeEach(setup)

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
    d.breaks.configure({ enabled: true, workMinutes: 30, breakMinutes: 5 })
    work(32)
    expect(said).toContain('break')
    d.breaks.configure({ enabled: false, workMinutes: 30, breakMinutes: 5 })
    expect(d.breaks.state.phase).toBe('none') // switching off drops the open offer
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
    d.breaks.snooze() // 30 min
    work(25) // 65 min of activity, still snoozed
    expect(said).not.toContain('break')
    work(8)
    expect(said).toContain('break')
    said.length = 0
    d.breaks.snooze() // snoozes the open offer
    expect(d.breaks.state.phase).toBe('none')
    d.breaks.configure({ enabled: false, workMinutes: 60, breakMinutes: 5 })
    d.breaks.trigger()
    expect(said).toEqual(['break'])
    expect(d.breaks.state.phase).toBe('offer')
  })

  it('the countdown starts only on request, then announces its end', () => {
    d.breaks.configure({ enabled: true, workMinutes: 60, breakMinutes: 1 })
    d.breaks.trigger()
    advance(5 * MIN)
    expect(d.breaks.state.phase).toBe('offer') // never by itself
    said.length = 0
    d.breaks.action('start')
    advance(MIN - 1000)
    expect(d.breaks.state.phase).toBe('running')
    expect(said).not.toContain('breakover')
    advance(1000)
    expect(d.breaks.state.phase).toBe('over')
    expect(said).toContain('breakover')
    expect(c.getInputs().state).toBe('happy')
    d.breaks.action('dismiss')
    expect(d.breaks.state.phase).toBe('none')
  })

  it('cancel stops the countdown without an announcement; stray actions are ignored', () => {
    let changes = 0
    d.breaks.subscribe(() => changes++)
    d.breaks.action('start')
    expect(changes).toBe(0)
    d.breaks.trigger()
    d.breaks.action('start')
    d.breaks.trigger() // ignored while running
    d.breaks.action('snooze')
    expect(d.breaks.state.phase).toBe('running')
    said.length = 0
    d.breaks.action('cancel')
    advance(10 * MIN)
    expect(d.breaks.state.phase).toBe('none')
    expect(said).not.toContain('breakover')
    expect(changes).toBe(3)
  })

  it('a snoozed offer comes back after 30 more minutes of work', () => {
    work(62)
    d.breaks.action('snooze')
    said.length = 0
    work(28)
    expect(said).not.toContain('break')
    work(4)
    expect(said).toContain('break')
  })
})

describe('phase 73 play on a break', () => {
  it('offers Play only while the break countdown runs', () => {
    let opened = 0
    d.breaks.onPlay = () => opened++
    d.breaks.action('play')
    d.breaks.trigger()
    d.breaks.action('play')
    d.breaks.action('start')
    d.breaks.action('play')
    expect(opened).toBe(1)
    expect(d.breaks.state.phase).toBe('running')
  })
})
