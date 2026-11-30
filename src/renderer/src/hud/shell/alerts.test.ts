import { describe, expect, it } from 'vitest'
import type { Task } from '@shared/notifications/tasks'
import { ALERT_COOLDOWN_MS, alertKey, makeAlertGate, newAlertKeys } from './alerts'

const task = (o: Partial<Task>): Task => ({
  id: 'a', kind: 'session', path: 'C:/p', name: 'p', state: 'running', summary: '', permission: null, since: 1, ...o
})

describe('alert keys', () => {
  it('only waiting and failed tasks alert', () => {
    expect(alertKey(task({ state: 'running' }))).toBeNull()
    expect(alertKey(task({ state: 'done' }))).toBeNull()
    expect(alertKey(task({ state: 'waiting' }))).toBe('a|1|waiting')
    expect(alertKey(task({ state: 'failed', since: 7 }))).toBe('a|7|failed')
  })
  it('returns only keys not seen yet', () => {
    const seen = new Set(['a|1|waiting'])
    const list = [task({ state: 'waiting' }), task({ id: 'b', state: 'failed' }), task({ id: 'c' })]
    expect(newAlertKeys(seen, list)).toEqual(['b|1|failed'])
    expect(newAlertKeys(new Set(['a|1|waiting', 'b|1|failed']), list)).toEqual([])
  })
  it('a second permission request of the same task is new', () => {
    expect(newAlertKeys(new Set(['a|1|waiting']), [task({ state: 'waiting', since: 2 })])).toEqual(['a|2|waiting'])
  })
})

describe('alert gate', () => {
  it('rate-limits repeated glitches and follows the reaction level', () => {
    let t = 10_000
    const gate = makeAlertGate(() => t)
    expect(gate.allow('alert-glitch')).toBe(true)
    t += 1000
    expect(gate.allow('alert-glitch')).toBe(false)
    t += ALERT_COOLDOWN_MS
    expect(gate.allow('alert-glitch')).toBe(true)
    gate.level = 'calm'
    t += ALERT_COOLDOWN_MS + 1
    expect(gate.allow('alert-glitch')).toBe(false)
    t += ALERT_COOLDOWN_MS
    expect(gate.allow('alert-glitch')).toBe(true)
  })
})
