// Pure helpers for rewinding a conversation: where to cut it and what stays.

/** The entry the conversation resumes at when `messageId` and everything after it is dropped; null = nothing stays. */
export function cutPoint(chain: { uuid: string }[], messageId: string): string | null {
  const i = chain.findIndex((m) => m.uuid === messageId)
  if (i < 0) throw new Error('That message is no longer in the conversation (it may have been compacted).')
  return chain[i - 1]?.uuid ?? null
}

/** The transcript up to and including `resumeAt`: a rewind the CLI has not written yet (nothing sent since). */
export function upTo<T extends { uuid: string }>(chain: T[], resumeAt: string | undefined): T[] {
  const i = resumeAt ? chain.findIndex((m) => m.uuid === resumeAt) : -1
  return i < 0 ? chain : chain.slice(0, i + 1)
}
