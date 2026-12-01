// Pure helpers for the word-by-word speech bubble: how many words are visible after some time.

/** Even pace used when no voice timing exists (about 330 words per minute, quick but readable). */
export const TEXT_MS_PER_WORD = 180
/** Pace of a spoken reply (about 150 words per minute); the end of speech snaps the rest into view. */
export const SPOKEN_MS_PER_WORD = 400
/** A long reply shows only its latest words, so the bubble stays small. */
export const MAX_SHOWN_WORDS = 28

export const splitWords = (text: string): string[] => text.split(/\s+/).filter(Boolean)

/** Words revealed after `elapsedMs`: at least one, never more than there are. */
export function wordsRevealed(total: number, elapsedMs: number, msPerWord: number): number {
  return Math.min(total, Math.max(1, Math.floor(elapsedMs / msPerWord) + 1))
}

/** The text to show when `count` words are revealed (the last MAX_SHOWN_WORDS of them). */
export function revealedText(words: string[], count: number): string {
  const shown = words.slice(0, count)
  const text = shown.slice(-MAX_SHOWN_WORDS).join(' ')
  return shown.length > MAX_SHOWN_WORDS ? `… ${text}` : text
}
