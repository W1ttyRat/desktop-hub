import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterAll, describe, expect, it } from 'vitest'
import { VOICE_PROFILES, type HostEvent } from '@shared/voice/voice'
import { VoiceHost } from './host'

// Real System.Speech on Windows: synthesize a sentence to a WAV, then recognize it through the same host.
// No microphone or speakers needed for the recognition half.
const live = process.platform === 'win32'
const dir = live ? mkdtempSync(join(tmpdir(), 'hub-voice-')) : ''
const host = new VoiceHost()
afterAll(() => {
  host.shutdown()
  if (dir) rmSync(dir, { recursive: true, force: true })
})

describe.skipIf(!live)('voice host (System.Speech loopback)', () => {
  it('starts and reports a recognizer', async () => {
    expect(await host.start()).toBe(true)
  }, 30_000)

  it('recognizes its own synthesized speech', async () => {
    const wav = join(dir, 'prompt.wav')
    await host.synthToWav('Please list the files in this project', wav)
    const heard = (await host.recognizeWav(wav)).toLowerCase()
    expect(heard).toContain('list')
    expect(heard).toContain('files')
  }, 60_000)

  // Visemes need a real audio output device, which CI runners don't have.
  it.skipIf(process.env.CI)('speaks with a viseme stream and ends cleanly', async () => {
    const events: HostEvent[] = []
    host.onEvent = (e) => events.push(e)
    await host.speak('Hello there, this is a test.')
    const start = Date.now()
    while (!events.some((e) => e.t === 'speak-end') && Date.now() - start < 20_000) await new Promise((r) => setTimeout(r, 50))
    host.onEvent = () => {}
    expect(events.some((e) => e.t === 'speak-start')).toBe(true)
    expect(events.filter((e) => e.t === 'viseme').length).toBeGreaterThan(5)
    expect(events.some((e) => e.t === 'speak-end')).toBe(true)
  }, 40_000)

  it('speaks as each character (SSML profile) and ends cleanly', async () => {
    for (const who of ['shard', 'volt', 'nyx'] as const) {
      const events: HostEvent[] = []
      host.onEvent = (e) => events.push(e)
      await host.speak('Hi. <Tom & Jerry> said "ok".', VOICE_PROFILES[who])
      const start = Date.now()
      while (!events.some((e) => e.t === 'speak-end' || e.t === 'error') && Date.now() - start < 20_000) await new Promise((r) => setTimeout(r, 50))
      host.onEvent = () => {}
      expect(events.filter((e) => e.t === 'error')).toEqual([])
      expect(events.some((e) => e.t === 'speak-end')).toBe(true)
    }
  }, 70_000)

  it('stop-speak cuts speech short with exactly one speak-end', async () => {
    const events: HostEvent[] = []
    host.onEvent = (e) => events.push(e)
    await host.speak('This is a rather long sentence that should never be finished because we stop it very early.')
    await new Promise((r) => setTimeout(r, 500))
    host.stopSpeaking()
    await new Promise((r) => setTimeout(r, 1500))
    host.onEvent = () => {}
    expect(events.filter((e) => e.t === 'speak-end')).toHaveLength(1)
  }, 30_000)
})
