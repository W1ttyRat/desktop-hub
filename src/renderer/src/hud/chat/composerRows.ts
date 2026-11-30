/** Prompt box sizing (phase 38a): rows at rest, auto-grow up to a cap, and a remembered manual height. */
export const COMPOSER_REST_ROWS = 5
export const COMPOSER_AUTO_MAX_ROWS = 12
export const COMPOSER_MIN_ROWS = 3
export const COMPOSER_MAX_ROWS = 20
export const COMPOSER_STORAGE_KEY = 'chat.composerHeight'

export function clampRows(rows: number): number {
  if (!Number.isFinite(rows)) return COMPOSER_REST_ROWS
  return Math.min(COMPOSER_MAX_ROWS, Math.max(COMPOSER_MIN_ROWS, Math.round(rows)))
}

/** Number of text lines (an empty text still counts as one). */
export function countLines(text: string): number {
  return text.split(/\r?\n/).length
}

/**
 * Visible rows: the user's remembered size is the floor, content can grow it up to
 * `COMPOSER_AUTO_MAX_ROWS` (or the remembered size when that is larger), then it scrolls.
 */
export function composerRows(text: string, remembered: number | null, wrappedLines?: number): number {
  const floor = clampRows(remembered ?? COMPOSER_REST_ROWS)
  const need = Math.max(countLines(text), wrappedLines ?? 0)
  const cap = Math.max(floor, COMPOSER_AUTO_MAX_ROWS)
  return Math.min(cap, Math.max(floor, need))
}

export function parseStoredRows(raw: string | null): number | null {
  if (raw === null) return null
  const n = Number(raw)
  return Number.isFinite(n) ? clampRows(n) : null
}
