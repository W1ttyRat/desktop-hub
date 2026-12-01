import type { ChatImage } from '@shared/chat/images'
import type { PresetId } from '@shared/projects/permissionPresets'
import type { PermissionModeId, SessionCommand, SessionEventBody, SessionModel, SessionStatus, TurnFile } from '@shared/ipc'

export type PermissionRequest = Extract<SessionEventBody, { kind: 'permission_request' }>

export type ChangedFile = TurnFile & { reverted?: boolean }

export type ChatItem =
  | { kind: 'user'; id: string; text: string; images?: ChatImage[] }
  | { kind: 'text'; id: string; text: string }
  | { kind: 'notice'; id: string; text: string }
  | { kind: 'changes'; id: string; files: ChangedFile[] }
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
  mode: PermissionModeId
  /** Null until main reports it (and for history-only tabs). */
  preset: { id: PresetId; custom: boolean } | null
  /** Tool approvals waiting for the user, oldest first. */
  pending: PermissionRequest[]
}

export const emptyChat = (): ChatState => ({
  items: [],
  status: 'starting',
  sessionId: null,
  model: null,
  models: [],
  commands: [],
  costUsd: 0,
  mode: 'default',
  preset: null,
  pending: []
})

/** Pure transcript reducer: one SessionEventBody in, new state out. */
export function reduceChat(s: ChatState, e: SessionEventBody): ChatState {
  switch (e.kind) {
    case 'status':
      return { ...s, status: e.status, error: e.error }
    case 'init':
      return { ...s, sessionId: e.sessionId, model: e.model }
    case 'ready':
      return { ...s, commands: e.commands, models: e.models }
    case 'user':
      return {
        ...s,
        items: [...s.items, { kind: 'user', id: e.id, text: e.text, ...(e.images ? { images: e.images } : {}) }]
      }
    case 'text':
      return { ...s, items: [...s.items, { kind: 'text', id: e.id, text: e.text }] }
    case 'notice':
      return { ...s, items: [...s.items, { kind: 'notice', id: `n${s.items.length}`, text: e.text }] }
    case 'changes':
      return { ...s, items: [...s.items, { kind: 'changes', id: e.id, files: e.files }] }
    case 'reverted':
      return {
        ...s,
        items: s.items.map((i) =>
          i.kind === 'changes' && i.id === e.id
            ? { ...i, files: i.files.map((f) => (f.path === e.path ? { ...f, reverted: true } : f)) }
            : i
        )
      }
    case 'rewound': {
      // History ids of block-form user messages carry a `:index` suffix.
      const at = s.items.findIndex((i) => i.kind === 'user' && i.id.split(':')[0] === e.messageId)
      return at < 0 ? s : { ...s, items: s.items.slice(0, at), pending: [] }
    }
    case 'tool_use':
      return { ...s, items: [...s.items, { kind: 'tool', id: e.id, name: e.name, input: e.input }] }
    case 'tool_result':
      return {
        ...s,
        items: s.items.map((i) =>
          i.kind === 'tool' && i.id === e.id && !i.result ? { ...i, result: { text: e.text, isError: e.isError } } : i
        )
      }
    case 'mode':
      return { ...s, mode: e.mode }
    case 'preset':
      return { ...s, preset: { id: e.preset, custom: e.custom } }
    case 'permission_request':
      return s.pending.some((p) => p.requestId === e.requestId) ? s : { ...s, pending: [...s.pending, e] }
    case 'permission_resolved':
      return { ...s, pending: s.pending.filter((p) => p.requestId !== e.requestId) }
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
