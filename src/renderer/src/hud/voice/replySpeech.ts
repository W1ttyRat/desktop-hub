import type { SessionEvent } from '@shared/ipc'
import { stripForSpeech } from '@shared/voice/voice'

export type ReplyAction = { kind: 'speak'; text: string } | { kind: 'stop' } | null

/**
 * Decides what to say aloud from the session event stream: only the final text block of a finished turn
 * (the answer, not the narration or tool output), only for the tab in front. A new prompt silences speech.
 */
export class ReplySpeechTracker {
  private last = new Map<string, string>()

  feed(e: SessionEvent, activeTab: string | null): ReplyAction {
    switch (e.kind) {
      case 'user':
        this.last.delete(e.tabId)
        return e.tabId === activeTab ? { kind: 'stop' } : null
      case 'text':
        this.last.set(e.tabId, e.text)
        return null
      case 'result': {
        const md = this.last.get(e.tabId)
        this.last.delete(e.tabId)
        if (e.isError || !md || e.tabId !== activeTab) return null
        const text = stripForSpeech(md)
        return text ? { kind: 'speak', text } : null
      }
      case 'status':
        if (e.status === 'closed' || e.status === 'error') this.last.delete(e.tabId)
        return null
      default:
        return null
    }
  }
}
