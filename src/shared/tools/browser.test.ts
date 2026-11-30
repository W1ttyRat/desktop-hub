import { describe, expect, it } from 'vitest'
import { isBrowsableUrl, normalizeBrowserUrl, trimUrlPunctuation } from './browser'

describe('browser urls', () => {
  it('allows only http(s) without credentials', () => {
    expect(isBrowsableUrl('https://example.com/a')).toBe(true)
    expect(isBrowsableUrl('http://localhost:3000')).toBe(true)
    for (const bad of ['file:///C:/x', 'javascript:alert(1)', 'data:text/html,hi', 'ftp://x.com', 'https://u:p@x.com', 'nope', ''])
      expect(isBrowsableUrl(bad)).toBe(false)
  })
  it('normalizes typed input', () => {
    expect(normalizeBrowserUrl('example.com')).toBe('https://example.com/')
    expect(normalizeBrowserUrl(' https://example.com/x ')).toBe('https://example.com/x')
    expect(normalizeBrowserUrl('localhost:5173')).toBe('http://localhost:5173/')
    expect(normalizeBrowserUrl('127.0.0.1:8080/a')).toBe('http://127.0.0.1:8080/a')
  })
  it('refuses other schemes and junk', () => {
    for (const bad of ['javascript:alert(1)', 'file:///etc/passwd', 'data:text/html,x', 'mailto:a@b.c', 'two words', '', 'chrome://settings'])
      expect(normalizeBrowserUrl(bad)).toBeNull()
  })
  it('trims trailing punctuation', () => expect(trimUrlPunctuation('https://x.dev/a).')).toBe('https://x.dev/a'))
})
