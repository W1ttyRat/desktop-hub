import { describe, expect, it } from 'vitest'
import { MAX_SHOWN_WORDS, revealedText, splitWords, wordsRevealed } from './reveal'

describe('reveal', () => {
  it('reveals one word at start and all at the end', () => {
    expect(wordsRevealed(5, 0, 100)).toBe(1)
    expect(wordsRevealed(5, 250, 100)).toBe(3)
    expect(wordsRevealed(5, 99999, 100)).toBe(5)
  })
  it('splits on any whitespace', () => {
    expect(splitWords(' a  b\nc ')).toEqual(['a', 'b', 'c'])
  })
  it('keeps only the latest words of a long reply', () => {
    const words = Array.from({ length: 40 }, (_, i) => `w${i}`)
    const t = revealedText(words, 40)
    expect(t.startsWith('… ')).toBe(true)
    expect(t.split(' ')).toHaveLength(MAX_SHOWN_WORDS + 1)
    expect(t.endsWith('w39')).toBe(true)
    expect(revealedText(words, 2)).toBe('w0 w1')
  })
})
