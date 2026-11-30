import { createHash } from 'node:crypto'
import { existsSync, mkdirSync, mkdtempSync, readdirSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import type { VoiceModelStatus } from '@shared/voice/neuralSpeech'
import { VoiceModel, type ModelSpec } from './voiceModel'

const data = Buffer.from('pretend archive')
const spec: ModelSpec = { name: 'm', url: 'https://example.test/m', bytes: data.length, sha256: createHash('sha256').update(data).digest('hex'), needed: ['model.onnx', 'voices.bin', 'tokens.txt', 'lexicon-us-en.txt', 'espeak-ng-data'] }

const extract = async (_archive: string, into: string): Promise<void> => {
  mkdirSync(join(into, 'm', 'espeak-ng-data'), { recursive: true })
  for (const f of ['model.onnx', 'voices.bin', 'tokens.txt', 'lexicon-us-en.txt']) writeFileSync(join(into, 'm', f), 'x')
}

let root = ''
beforeEach(() => (root = mkdtempSync(join(tmpdir(), 'hub-model-'))))
afterEach(() => rmSync(root, { recursive: true, force: true }))

describe('VoiceModel', () => {
  it('installs a verified download and leaves no temporary files', async () => {
    const seen: VoiceModelStatus['state'][] = []
    const model = new VoiceModel(root, (s) => seen.push(s.state), async () => new Response(data), spec, extract)
    expect(model.status()).toEqual({ state: 'missing' })
    await model.install()
    expect(model.status()).toEqual({ state: 'ready' })
    expect(seen).toContain('installing')
    expect(seen.at(-1)).toBe('ready')
    expect(readdirSync(root)).toEqual(['m'])
  })

  it('rejects a file with the wrong contents without unpacking it', async () => {
    const bad = Buffer.from('pretend archivX')
    const model = new VoiceModel(root, () => {}, async () => new Response(bad), spec, extract)
    await model.install()
    expect(model.status().state).toBe('error')
    expect(existsSync(model.dir)).toBe(false)
    expect(readdirSync(root)).toEqual([])
  })

  it('reports an HTTP failure', async () => {
    const model = new VoiceModel(root, () => {}, async () => new Response('', { status: 404 }), spec, extract)
    await model.install()
    expect(model.status()).toEqual({ state: 'error', message: 'Download failed (HTTP 404)' })
  })
})
