import { describe, expect, it } from 'vitest'
import { VISEME_COUNT } from '../mascot/mascot'
import { mouthForSapiViseme, parseHostLine, SAPI_TO_MOUTH, ssmlFor, stripForSpeech, VOICE_CHARACTERS, VOICE_PROFILES } from './voice'

describe('viseme map', () => {
  it('covers all 22 SAPI visemes and stays inside the mascot range', () => {
    expect(SAPI_TO_MOUTH).toHaveLength(22)
    for (const m of SAPI_TO_MOUTH) {
      expect(m).toBeGreaterThanOrEqual(0)
      expect(m).toBeLessThan(VISEME_COUNT)
    }
  })
  it('closes the mouth for silence and lip-closed sounds, opens it for aa', () => {
    expect(mouthForSapiViseme(0)).toBe(0)
    expect(mouthForSapiViseme(21)).toBe(0)
    expect(mouthForSapiViseme(2)).toBe(3)
  })
  it('treats unknown ids as closed', () => {
    expect(mouthForSapiViseme(99)).toBe(0)
    expect(mouthForSapiViseme(-1)).toBe(0)
    expect(mouthForSapiViseme(Number.NaN)).toBe(0)
  })
})

describe('stripForSpeech', () => {
  it('drops code blocks, links, urls, markup and list bullets', () => {
    const md = [
      '# Title',
      '',
      'Use **bold** and `npm test` here. See [the docs](https://x.dev/a) or https://y.dev/b.',
      '',
      '```ts',
      'const secret = 1',
      '```',
      '',
      '- first item',
      '- second item'
    ].join('\n')
    expect(stripForSpeech(md)).toBe('Title Use bold and npm test here. See the docs or first item second item')
  })
  it('drops an unterminated code fence to the end', () => {
    expect(stripForSpeech('Done.\n```\nrm -rf')).toBe('Done.')
  })
  it('caps long text at a sentence boundary', () => {
    const long = 'This is a sentence. '.repeat(100)
    const out = stripForSpeech(long, 100)
    expect(out.length).toBeLessThanOrEqual(100)
    expect(out.endsWith('.')).toBe(true)
  })
  it('returns an empty string for code-only replies', () => {
    expect(stripForSpeech('```js\nx()\n```')).toBe('')
  })
})

describe('parseHostLine', () => {
  it('parses known events', () => {
    expect(parseHostLine('{"t":"ready","recognizer":true}')).toEqual({ t: 'ready', recognizer: true })
    expect(parseHostLine('{"t":"heard","text":"  hello  "}')).toEqual({ t: 'heard', text: 'hello' })
    expect(parseHostLine('{"t":"viseme","id":4,"ms":80}')).toEqual({ t: 'viseme', id: 4, ms: 80 })
    expect(parseHostLine('{"t":"speak-end"}')).toEqual({ t: 'speak-end' })
  })
  it('ignores junk, a BOM prefix is tolerated', () => {
    expect(parseHostLine('not json')).toBeNull()
    expect(parseHostLine('{"t":"nope"}')).toBeNull()
    expect(parseHostLine('{"t":"viseme"}')).toBeNull()
    expect(parseHostLine('﻿{"t":"listening"}')).toEqual({ t: 'listening' })
  })
})

describe('voice profiles', () => {
  it('every character has its own pitch/rate combination', () => {
    const keys = VOICE_CHARACTERS.map((c) => `${VOICE_PROFILES[c].pitch}/${VOICE_PROFILES[c].rate}`)
    expect(new Set(keys).size).toBe(VOICE_CHARACTERS.length)
  })
  it('ssml escapes the text and carries signed prosody', () => {
    const x = ssmlFor('a < b & "c"', VOICE_PROFILES.shard)
    expect(x).toContain('a &lt; b &amp; &quot;c&quot;')
    expect(x).toContain('pitch="-12%"')
    expect(x).toContain('rate="+6%"')
    expect(x).not.toMatch(/<b/)
  })
})
