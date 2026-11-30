import { describe, expect, it } from 'vitest'
import { initialMascot, reduceMascot, MASCOT_STATES } from './mascot'

describe('reduceMascot', () => {
  it('talking state turns isTalking on and leaving it turns it off with a closed mouth', () => {
    let s = reduceMascot(initialMascot, { type: 'setState', state: 'talking' })
    expect(s.isTalking).toBe(true)
    s = reduceMascot(s, { type: 'viseme', index: 4 })
    expect(s.visemeIndex).toBe(4)
    s = reduceMascot(s, { type: 'setState', state: 'thinking' })
    expect(s).toMatchObject({ isTalking: false, visemeIndex: 0, emotion: 'curious' })
  })

  it('setTalking(false) returns a talking mascot to idle but keeps other states', () => {
    const talking = reduceMascot(initialMascot, { type: 'setTalking', value: true })
    expect(talking.state).toBe('talking')
    expect(reduceMascot(talking, { type: 'setTalking', value: false }).state).toBe('idle')
    const happy = reduceMascot(initialMascot, { type: 'setState', state: 'happy' })
    expect(reduceMascot(happy, { type: 'setTalking', value: false }).state).toBe('happy')
  })

  it('clamps look and viseme, and counts triggers', () => {
    let s = reduceMascot(initialMascot, { type: 'look', x: 5, y: -9 })
    expect([s.lookX, s.lookY]).toEqual([1, -1])
    s = reduceMascot(s, { type: 'look', x: NaN, y: 0.5 })
    expect([s.lookX, s.lookY]).toEqual([0, 0.5])
    s = reduceMascot(s, { type: 'viseme', index: 99 })
    expect(s.visemeIndex).toBe(7)
    s = reduceMascot(reduceMascot(reduceMascot(s, { type: 'blink' }), { type: 'blink' }), { type: 'poke' })
    expect([s.blink, s.poke]).toEqual([2, 1])
  })

  it('every state is reachable and sleeping keeps the emotion', () => {
    for (const state of MASCOT_STATES) expect(reduceMascot(initialMascot, { type: 'setState', state }).state).toBe(state)
    const sad = reduceMascot(initialMascot, { type: 'setState', state: 'sad' })
    expect(reduceMascot(sad, { type: 'setState', state: 'sleeping' }).emotion).toBe('sad')
  })
})

describe('pose', () => {
  it('sets pose and facing, keeps facing when omitted, and is a no-op when unchanged', () => {
    const a = reduceMascot(initialMascot, { type: 'pose', pose: 'walk', facing: -1 })
    expect(a).toMatchObject({ pose: 'walk', facing: -1 })
    const b = reduceMascot(a, { type: 'pose', pose: 'sit' })
    expect(b).toMatchObject({ pose: 'sit', facing: -1 })
    expect(reduceMascot(b, { type: 'pose', pose: 'sit' })).toBe(b)
  })
})
