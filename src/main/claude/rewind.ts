// Pure helpers for rewinding a conversation: where to cut it and what stays.
import type { SessionIndexEntry } from '@shared/ipc'

/** The entry the conversation resumes at when `messageId` and everything after it is dropped; null = nothing stays. */
export function cutPoint(chain: { uuid: string }[], messageId: string): string | null {
  const i = chain.findIndex((m) => m.uuid === messageId)
  if (i < 0) throw new Error('That message is no longer in the conversation (it may have been compacted).')
  return chain[i - 1]?.uuid ?? null
}

/**
 * The entry without its saved cut if the transcript grew since the rewind (e.g. the session was continued in a
 * terminal), so that the cut does not hide that work; null while the cut still holds.
 */
export function dropStaleCut(entry: SessionIndexEntry, chain: { uuid: string }[]): SessionIndexEntry | null {
  const tail = chain.at(-1)?.uuid
  if (!entry.resumeAt || !tail || tail === entry.resumeTail) return null
  const { resumeAt: _at, resumeTail: _tail, ...rest } = entry
  return rest
}

/** The transcript up to and including `resumeAt`: a rewind the CLI has not written yet (nothing sent since). */
export function upTo<T extends { uuid: string }>(chain: T[], resumeAt: string | undefined): T[] {
  const i = resumeAt ? chain.findIndex((m) => m.uuid === resumeAt) : -1
  return i < 0 ? chain : chain.slice(0, i + 1)
}
