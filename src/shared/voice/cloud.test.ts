import { describe, expect, it } from 'vitest'
import { CLOUD_PRESETS, CLOUD_STYLE, DEFAULT_CLOUD, parseFishId, sanitizeCloud, selectedCloudVoice, styledLine, voicesFor, wavSamples } from './cloud'

const ID = 'a'.repeat(32)

describe('parseFishId', () => {
  it('takes a bare id or a model link', () => {
    expect(parseFishId(` ${ID.toUpperCase()} `)).toBe(ID)
    expect(parseFishId(`https://fish.audio/app/m/${ID}`)).toBe(ID)
    expect(parseFishId(`https://fish.audio/app/m/${ID}/?x=1`)).toBe(ID)
  })
  it('rejects anything else', () => {
    expect(parseFishId('abc')).toBeNull()
    expect(parseFishId(`http://fish.audio/app/m/${ID}`)).toBeNull()
    expect(parseFishId(`https://evil.example/app/m/${ID}`)).toBeNull()
  })
})

describe('sanitizeCloud', () => {
  it('falls back to the defaults for junk', () => {
    expect(sanitizeCloud(null)).toEqual(DEFAULT_CLOUD)
    expect(sanitizeCloud('x')).toEqual(DEFAULT_CLOUD)
  })
  it('drops malformed and duplicate customs and unknown choices', () => {
    const s = sanitizeCloud({
      enabled: true,
      customs: [{ id: 'c1', label: ' Mine ', fishId: ID }, { id: 'c1', label: 'dup', fishId: ID }, { id: 'c2', label: 'bad', fishId: 'zzz' }, 5],
      choice: { nyx: 'c1', volt: 'nope', shard: CLOUD_PRESETS.shard[0].id, other: 'c1' }
    })
    expect(s.customs).toEqual([{ id: 'c1', label: 'Mine', fishId: ID }])
    expect(s.choice).toEqual({ nyx: 'c1', shard: 'shard-1' })
    expect(s.enabled).toBe(true)
  })
})

describe('selectedCloudVoice', () => {
  it('is null while off, the first preset by default, and the chosen custom otherwise', () => {
    expect(selectedCloudVoice(DEFAULT_CLOUD, 'nyx')).toBeNull()
    const on = { ...DEFAULT_CLOUD, enabled: true }
    expect(selectedCloudVoice(on, 'nyx')).toBe(CLOUD_PRESETS.nyx[0])
    const custom = { id: 'c1', label: 'Mine', fishId: ID }
    const s = { ...on, customs: [custom], choice: { nyx: 'c1' } }
    expect(selectedCloudVoice(s, 'nyx')).toBe(custom)
    expect(voicesFor('volt', [custom]).at(-1)).toBe(custom)
  })
})

describe('styledLine', () => {
  it('adds the character style unless the text brings its own tag', () => {
    expect(styledLine('nyx', 'Hello.')).toBe(`${CLOUD_STYLE.nyx} Hello.`)
    expect(styledLine('nyx', '[whisper] Hello.')).toBe('[whisper] Hello.')
  })
})

describe('wavSamples', () => {
  function wav(frames: number[], dataSize = frames.length * 2): Uint8Array {
    const b = new Uint8Array(44 + frames.length * 2)
    const v = new DataView(b.buffer)
    b.set([...'RIFF'].map((c) => c.charCodeAt(0)), 0)
    b.set([...'WAVEfmt '].map((c) => c.charCodeAt(0)), 8)
    v.setUint32(16, 16, true)
    v.setUint16(20, 1, true)
    v.setUint16(22, 1, true)
    v.setUint32(24, 44100, true)
    v.setUint16(34, 16, true)
    b.set([...'data'].map((c) => c.charCodeAt(0)), 36)
    v.setUint32(40, dataSize, true)
    frames.forEach((f, i) => v.setInt16(44 + i * 2, f, true))
    return b
  }
  it('reads mono 16-bit samples', () => {
    const r = wavSamples(wav([0, 16384, -32768]))
    expect(r.sampleRate).toBe(44100)
    expect([...r.samples]).toEqual([0, 0.5, -1])
  })
  it('copes with the streamed size Fish writes', () => {
    expect(wavSamples(wav([1, 2, 3], 0xffffff00)).samples).toHaveLength(3)
  })
  it('rejects other data', () => {
    expect(() => wavSamples(new Uint8Array(20))).toThrow()
  })
})
