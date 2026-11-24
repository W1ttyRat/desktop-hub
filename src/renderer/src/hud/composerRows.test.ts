import { describe, expect, it } from 'vitest'
import { clampRows, composerRows, countLines, parseStoredRows } from './composerRows'

describe('composerRows', () => {
  it('rests at 5 rows', () => {
    expect(composerRows('', null)).toBe(5)
    expect(composerRows('one\ntwo', null)).toBe(5)
  })
  it('grows with content up to 12, then holds', () => {
    expect(composerRows('a\n'.repeat(7), null)).toBe(8)
    expect(composerRows('a\n'.repeat(40), null)).toBe(12)
  })
  it('counts wrapped lines too', () => {
    expect(composerRows('one long line', null, 9)).toBe(9)
  })
  it('respects a remembered size as the floor and cap', () => {
    expect(composerRows('x', 8)).toBe(8)
    expect(composerRows('a\n'.repeat(40), 16)).toBe(16)
  })
  it('clamps to 3..20 and survives junk', () => {
    expect(clampRows(1)).toBe(3)
    expect(clampRows(99)).toBe(20)
    expect(clampRows(NaN)).toBe(5)
    expect(parseStoredRows('abc')).toBeNull()
    expect(parseStoredRows(null)).toBeNull()
    expect(parseStoredRows('30')).toBe(20)
  })
  it('counts lines on CRLF', () => {
    expect(countLines('a\r\nb\r\nc')).toBe(3)
  })
})
