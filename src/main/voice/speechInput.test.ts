import { mkdtempSync, readFileSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterAll, describe, expect, it, vi } from 'vitest'
import { SpeechInput } from './speechInput'

const dir = mkdtempSync(join(tmpdir(), 'hub-speech-'))
afterAll(() => rmSync(dir, { recursive: true, force: true }))

function setup(asrReady = true, kwsReady = true) {
  const client = () => ({ call: vi.fn(async () => 'hello'), feed: vi.fn(), stop: vi.fn(), onWake: () => {}, onCrash: (_e: Error) => {} })
  const asrClient = client()
  const wakeClient = client()
  const events = { wakes: 0, errors: [] as string[] }
  const input = new SpeechInput({
    asr: { dir: 'asr', ready: () => asrReady },
    kws: { dir: 'kws', ready: () => kwsReady },
    asrClient,
    wakeClient,
    dataDir: dir,
    onWake: () => events.wakes++,
    onError: (m) => events.errors.push(m)
  })
  return { input, asrClient, wakeClient, events }
}

const second = new Float32Array(16_000)

describe('SpeechInput', () => {
  it('uses Windows recognition until the model is installed', async () => {
    const { input } = setup(false)
    expect(input.engine()).toBe('windows')
    await expect(input.transcribe(second)).rejects.toThrow('not available')
  })

  it('transcribes with Parakeet and skips a stray click', async () => {
    const { input, asrClient } = setup()
    expect(await input.transcribe(new Float32Array(100))).toBe('')
    expect(asrClient.call).not.toHaveBeenCalled()
    expect(await input.transcribe(second)).toBe('hello')
    expect(asrClient.call).toHaveBeenCalledWith({ c: 'transcribe', modelDir: 'asr', samples: second })
  })

  it('falls back to Windows recognition after Parakeet fails', async () => {
    const { input, asrClient } = setup()
    asrClient.call.mockRejectedValueOnce(new Error('bad model'))
    await expect(input.warm()).rejects.toThrow('bad model')
    expect(input.engine()).toBe('windows')
    expect(asrClient.stop).toHaveBeenCalled()
  })

  it("writes the character's keywords and restarts the spotter", async () => {
    const { input, wakeClient, events } = setup()
    await input.startWake('nyx')
    const file = join(dir, 'wake-nyx.txt')
    expect(readFileSync(file, 'utf8').trim().split('\n')).toHaveLength(3)
    expect(wakeClient.stop).toHaveBeenCalled()
    expect(wakeClient.call).toHaveBeenCalledWith({ c: 'wake-start', modelDir: 'kws', keywordsFile: file })
    wakeClient.onWake()
    wakeClient.onCrash(new Error('gone'))
    expect(events.wakes).toBe(1)
    expect(events.errors[0]).toContain('gone')
  })

  it('refuses the wake word without its model', async () => {
    await expect(setup(true, false).input.startWake('shard')).rejects.toThrow('download')
  })
})
