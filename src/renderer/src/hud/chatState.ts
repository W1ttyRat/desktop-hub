import type { SessionCommand, SessionEventBody, SessionModel, SessionStatus } from '@shared/ipc'

export type ChatItem =
  | { kind: 'user'; id: string; text: string }
  | { kind: 'text'; id: string; text: string }
  | { kind: 'notice'; id: string; text: string }
  | { kind: 'tool'; id: string; name: string; input: string; result?: { text: string; isError: boolean } }

export interface ChatState {
  items: ChatItem[]
  status: SessionStatus
  error?: string
  sessionId: string | null
  model: string | null
  models: SessionModel[]
  commands: SessionCommand[]
  /** Cumulative `total_cost_usd` from the latest result message. */
  costUsd: number
}

export const emptyChat = (): ChatState => ({
  items: [],
  status: 'starting',
  sessionId: null,
  model: null,
  models: [],
  commands: [],
  costUsd: 0
})

/** Pure transcript reducer: one SessionEventBody in, new state out. */
export function reduceChat(s: ChatState, e: SessionEventBody): ChatState {
  switch (e.kind) {
    case 'status':
      return { ...s, status: e.status, error: e.error }
    case 'init':
      return { ...s, sessionId: e.sessionId, model: e.model, models: e.models, commands: e.commands }
    case 'commands':
      return { ...s, commands: e.commands }
    case 'user':
      return { ...s, items: [...s.items, { kind: 'user', id: e.id, text: e.text }] }
    case 'text':
      return { ...s, items: [...s.items, { kind: 'text', id: e.id, text: e.text }] }
    case 'notice':
      return { ...s, items: [...s.items, { kind: 'notice', id: `n${s.items.length}`, text: e.text }] }
    case 'tool_use':
      return { ...s, items: [...s.items, { kind: 'tool', id: e.id, name: e.name, input: e.input }] }
    case 'tool_result':
      return {
        ...s,
        items: s.items.map((i) =>
          i.kind === 'tool' && i.id === e.id && !i.result ? { ...i, result: { text: e.text, isError: e.isError } } : i
        )
      }
    case 'result':
      return {
        ...s,
        costUsd: e.costUsd,
        items: e.isError
          ? [...s.items, { kind: 'notice', id: `r${s.items.length}`, text: `Turn failed: ${e.error ?? 'unknown error'}` }]
          : s.items
      }
  }
}

/** Prepend a resumed transcript before whatever live events already arrived. */
export function withHistory(s: ChatState, history: SessionEventBody[]): ChatState {
  const base = history.reduce(reduceChat, emptyChat())
  return { ...s, items: [...base.items, ...s.items] }
}
