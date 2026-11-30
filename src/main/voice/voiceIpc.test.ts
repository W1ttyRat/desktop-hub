// Tests that a spoken line whose character lookup is slow never overrides a newer request or a stop.
import { describe, expect, it, vi } from 'vitest'
import { IPC } from '@shared/ipc'
import { registerVoiceIpc } from './voiceIpc'

const m = vi.hoisted(() => ({
  handlers: new Map<string, (...args: unknown[]) => Promise<unknown>>(),
  spoken: [] as string[],
  lookups: [] as (() => void)[]
}))
vi.mock('electron', () => ({
  app: { getPath: () => 'tmp' },
  BrowserWindow: { getAllWindows: () => [] },
  ipcMain: { handle: (channel: string, fn: (...args: unknown[]) => Promise<unknown>) => m.handlers.set(channel, fn), on: () => {} },
  net: {}
}))
vi.mock('./host', () => ({
  VoiceHost: class {
    speak = async (text: string): Promise<void> => void m.spoken.push(text)
    stopSpeaking(): void {}
  }
}))
// Both load a worker through Electron when imported.
vi.mock('./recognizer', () => ({ RecognizerClient: class {} }))
vi.mock('./synth', () => ({ SynthClient: class {} }))
vi.mock('../packs/packs',() => ({
  characterVoice: () => new Promise((resolve) => m.lookups.push(() => resolve(null)))
}))

registerVoiceIpc()
const call = (channel: string, ...args: unknown[]): Promise<unknown> => Promise.resolve(m.handlers.get(channel)!({}, ...args))

describe('voice speak requests', () => {
  it('drops a line that a newer one or a stop overtook during the lookup', async () => {
    const old = call(IPC.voiceSpeak, 'old', 'pack:a')
    const newer = call(IPC.voiceSpeak, 'new', 'pack:b')
    m.lookups[1]()
    await newer
    m.lookups[0]()
    await old
    expect(m.spoken).toEqual(['new'])

    const stopped = call(IPC.voiceSpeak, 'stopped', 'pack:a')
    await call(IPC.voiceStopSpeak)
    m.lookups[2]()
    await stopped
    expect(m.spoken).toEqual(['new'])
  })
})
