// Tests the character pack format: manifest checks, safe paths, names and the rigs packs register.
import { afterEach, describe, expect, it } from 'vitest'
import { extraModels, isLive2dCharacter, isSeatedModel, LIVE2D_CHARACTERS, modelFor, registerRig, unregisterRig, DEFAULT_GAINS } from '../mascot/live2d'
import { builtinManifest } from './builtin'
import { freeName, isPackId, isSafePath, PackError, parseManifest, slugFor } from './manifest'

const copy = (): Record<string, unknown> => JSON.parse(JSON.stringify(builtinManifest('volt'))) as Record<string, unknown>

const problems = (raw: unknown): string => {
  try {
    parseManifest(raw)
    return ''
  } catch (e) {
    expect(e).toBeInstanceOf(PackError)
    return (e as Error).message
  }
}

describe('parseManifest', () => {
  it('accepts every built-in character as written', () => {
    for (const c of LIVE2D_CHARACTERS) expect(parseManifest(JSON.parse(JSON.stringify(builtinManifest(c))))).toEqual(builtinManifest(c))
  })

  it('fills in what is optional', () => {
    const raw = { format: 1, name: 'A', persona: 'B', voice: { neural: { sid: 1, speed: 1 } }, models: { stand: { moc: 'a.moc3', textures: ['a.png'] } } }
    const m = parseManifest(raw)
    expect(m.signature).toBe('none')
    expect(m.motion.gains).toEqual(DEFAULT_GAINS)
    expect(m.parameters).toEqual({})
    expect(m.voice.wake).toBeUndefined()
  })

  it('lists every problem', () => {
    const text = problems({ ...copy(), name: '', signature: 'fire', models: { stand: { moc: '../a.moc3', textures: [] } } })
    for (const part of ['"name"', '"signature"', '"models.stand.moc"', '"models.stand.textures"']) expect(text).toContain(part)
  })

  it('refuses another format, a wild gain, odd wake lines and parameter ids', () => {
    expect(problems({ ...copy(), format: 2 })).toContain('"format"')
    expect(problems([])).toContain('JSON object')
    expect(problems({ ...copy(), motion: { gains: { angleX: 900 } } })).toContain('motion.gains.angleX')
    expect(problems({ ...copy(), voice: { neural: { sid: 1, speed: 1 }, wake: { phrase: 'Hi', keywords: ['a\nb'] } } })).toContain('voice.wake.keywords')
    expect(problems({ ...copy(), parameters: { ParamAngleX: 'a b' } })).toContain('"parameters"')
  })
})

describe('names and ids', () => {
  it('keeps paths inside the pack', () => {
    expect(isSafePath('stand/model.moc3')).toBe(true)
    for (const p of ['../a', '/a', 'a//b', 'C:/a', 'a\\b', 'a/./b', '']) expect(isSafePath(p)).toBe(false)
  })

  it('makes folder names and free character names', () => {
    expect(slugFor('Volt Två!', [])).toBe('volt-tva')
    expect(slugFor('日本', [])).toBe('character')
    expect(slugFor('Volt', ['volt', 'volt-2'])).toBe('volt-3')
    expect(isPackId(`pack:${slugFor('x'.repeat(99), [])}`)).toBe(true)
    expect(freeName('volt', ['Volt'])).toBe('volt 2')
  })
})

describe('pack rigs', () => {
  afterEach(() => unregisterRig('pack:a'))

  it('draws a pack with the models it has', () => {
    registerRig('pack:a', { walk: 0.5, run: 0.8, frontHair: 'swing', gains: DEFAULT_GAINS, walkModel: false, seat: { y: 1, height: 0.8 }, halo: false })
    expect(isLive2dCharacter('pack:a')).toBe(true)
    expect(modelFor('pack:a', 'walk')).toBe('pack:a')
    expect(modelFor('pack:a', 'perch')).toBe('pack:a#sit')
    expect(extraModels('pack:a')).toEqual(['pack:a#sit'])
    expect(isSeatedModel('pack:a#sit')).toBe(true)
    unregisterRig('pack:a')
    expect(isLive2dCharacter('pack:a')).toBe(false)
    expect(isSeatedModel('pack:a#sit')).toBe(false)
  })
})
