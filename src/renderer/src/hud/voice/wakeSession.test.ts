// Tests the wake word flow from listening to a finished sentence.
import { describe, expect, it } from 'vitest'
import type { MicLight } from '@shared/voice/speech'
import { WakeSession } from './wakeSession'

const chunk = (level: number): Float32Array => new Float32Array(1600).fill(level)

function setup() {
  const log = { spotted: 0, lights: [] as MicLight[], sentences: [] as number[], paused: false }
  let done = (): void => {}
  const session = new WakeSession({
    spot: () => log.spotted++,
    paused: () => log.paused,
    light: (l) => log.lights.push(l),
    sentence: (s) => {
      log.sentences.push(s.length)
      return new Promise<void>((r) => (done = r))
    }
  })
  const feed = (level: number, n: number): void => {
    for (let i = 0; i < n; i++) session.feed(chunk(level))
  }
  return { log, session, feed, done: () => done() }
}

describe('WakeSession', () => {
  it('spots until woken, then sends one sentence and goes back to spotting', async () => {
    const { log, session, feed, done } = setup()
    feed(0.002, 3)
    expect(log.spotted).toBe(3)
    expect(session.wake()).toBe(true)
    expect(session.wake()).toBe(false)
    feed(0.1, 10)
    feed(0.002, 13)
    expect(log.sentences).toEqual([23 * 1600])
    expect(log.lights).toEqual(['listening', 'wake'])
    // Busy transcribing: nothing is spotted or woken.
    feed(0.002, 2)
    expect(session.wake()).toBe(false)
    expect(log.spotted).toBe(3)
    done()
    await new Promise((r) => setTimeout(r, 0))
    feed(0.002, 1)
    expect(log.spotted).toBe(4)
  })

  it('sends nothing when no speech follows the wake word', () => {
    const { log, session, feed } = setup()
    session.wake()
    feed(0.002, 60)
    expect(log.sentences).toEqual([])
    expect(log.lights).toEqual(['listening', 'wake'])
  })

  it('ignores the microphone while paused and drops a sentence in progress', () => {
    const { log, session, feed } = setup()
    log.paused = true
    expect(session.wake()).toBe(false)
    feed(0.1, 3)
    expect(log.spotted).toBe(0)
    log.paused = false
    session.wake()
    feed(0.1, 5)
    log.paused = true
    feed(0.1, 1)
    log.paused = false
    feed(0.002, 20)
    expect(log.sentences).toEqual([])
    expect(log.spotted).toBe(20)
  })
})
