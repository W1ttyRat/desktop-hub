/** In-app browser tab contracts. Pure helpers are shared by main (enforcement) and renderer (address bar). */
export interface BrowserState {
  id: string
  url: string
  title: string
  loading: boolean
  canGoBack: boolean
  canGoForward: boolean
  /** Set when a navigation was refused (non-http(s)) or failed. */
  error?: string
}

export interface BrowserBounds {
  x: number
  y: number
  width: number
  height: number
}

export type BrowserAction = 'back' | 'forward' | 'reload' | 'stop'

/** Only plain http(s) pages (no credentials in the URL) may load in the browser tab. */
export function isBrowsableUrl(raw: string): boolean {
  try {
    const u = new URL(raw)
    return (u.protocol === 'http:' || u.protocol === 'https:') && !u.username && !u.password
  } catch {
    return false
  }
}

/**
 * Turns what the user typed into a URL to load, or null if it can't be one.
 * "example.com" gets https://; "localhost:3000" gets http://; other schemes (file:, javascript:, data:…) are refused.
 */
export function normalizeBrowserUrl(input: string): string | null {
  const t = input.trim()
  if (!t || /\s/.test(t)) return null
  if (/^[a-z][a-z0-9+.-]*:\/\//i.test(t)) return isBrowsableUrl(t) ? new URL(t).toString() : null
  // "javascript:alert(1)", "data:…", "file:…", "mailto:x" — a scheme without "//" that is not host:port.
  if (/^[a-z][a-z0-9+.-]*:/i.test(t) && !/^[^/]+:\d+(\/|$)/.test(t)) return null
  const local = /^(localhost|127\.0\.0\.1|\[::1\])(:\d+)?(\/|$)/i.test(t)
  const candidate = `${local ? 'http' : 'https'}://${t}`
  return isBrowsableUrl(candidate) ? new URL(candidate).toString() : null
}

/** Strips trailing sentence punctuation from a URL found in text, e.g. "see https://x.dev/a)." */
export function trimUrlPunctuation(u: string): string {
  return u.replace(/[)\].,;:!?'"]+$/, '')
}
