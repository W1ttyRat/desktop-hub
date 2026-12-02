// IPC: Claude session contracts.
import type { ChatImage, ImageUpload } from '../chat/images'
import type { WorktreeRef } from '../git/worktree'
import type { PresetId } from '../projects/permissionPresets'
import type { AskQuestion, QuestionAnswer } from './questions'

/** One resumable session in the hub's own index (the SDK keeps the transcript itself). */
export interface SessionIndexEntry {
  sessionId: string
  cwd: string
  /** First prompt cut to 60 chars (the default display name). */
  title: string
  /** First prompt up to 2000 chars, for search (absent on entries older than phase 20). */
  firstPrompt?: string
  lastUsed: number
  /** Set when the session runs in its own git worktree; `cwd` stays the project folder. */
  worktree?: WorktreeRef
  /** Chat rewound with nothing sent since: resume the transcript only up to this entry. */
  resumeAt?: string
  /** The transcript's last entry when it was cut; a different one means it was continued elsewhere. */
  resumeTail?: string
}

export interface SessionCommand {
  name: string
  description: string
  argumentHint: string
}

export interface SessionModel {
  value: string
  displayName: string
}

export type SessionStatus = 'starting' | 'idle' | 'running' | 'error' | 'closed'

/** Same names as the SDK's `PermissionMode` (verified in sdk.d.ts). */
export const PERMISSION_MODE_IDS = ['default', 'acceptEdits', 'plan', 'auto', 'dontAsk', 'bypassPermissions'] as const
export type PermissionModeId = (typeof PERMISSION_MODE_IDS)[number]

export type PermissionDecision = 'allow' | 'deny' | 'always'

export const REWIND_SCOPES = ['both', 'chat', 'files'] as const
export type RewindScope = (typeof REWIND_SCOPES)[number]

/** What a file rewind would change (a dry run). */
export interface RewindPreview {
  canRewind: boolean
  error?: string
  files: string[]
  insertions: number
  deletions: number
}

/** One file a turn changed, with its diff (unified hunks, no file header). */
export interface TurnFile {
  /** Relative to the working folder when inside it. */
  path: string
  status: 'added' | 'modified' | 'deleted'
  added: number
  removed: number
  diff: string
  /** Why there is no diff (binary, too large). */
  note?: string
  revertable: boolean
}

/** Everything the renderer needs to draw a transcript; deliberately not the raw SDK message shape. */
export type SessionEventBody =
  | { kind: 'status'; status: SessionStatus; error?: string }
  /** Process is up (control handshake done): commands and models are known. */
  | { kind: 'ready'; commands: SessionCommand[]; models: SessionModel[] }
  /** The CLI's system init; with streaming input it only arrives once the first message is sent. */
  | { kind: 'init'; sessionId: string; model: string }
  | { kind: 'user'; id: string; text: string; images?: ChatImage[] }
  | { kind: 'text'; id: string; text: string }
  | { kind: 'tool_use'; id: string; name: string; input: string }
  | { kind: 'tool_result'; id: string; text: string; isError: boolean }
  | { kind: 'result'; costUsd: number; isError: boolean; error?: string }
  | { kind: 'notice'; text: string }
  /** The files the turn that just ended changed (sent before its `result`). */
  | { kind: 'changes'; id: string; files: TurnFile[] }
  /** One file of a `changes` card was put back. */
  | { kind: 'reverted'; id: string; path: string }
  /** The chat was rewound: this user message and everything after it is gone. */
  | { kind: 'rewound'; messageId: string }
  | { kind: 'mode'; mode: PermissionModeId }
  /** The session's permission preset; `custom` once the mode or rules were changed by hand. */
  | { kind: 'preset'; preset: PresetId; custom: boolean }
  /** Claude wants to use a tool and the mode says to ask. Answer with `sessions.respondPermission`. */
  | {
      kind: 'permission_request'
      requestId: string
      toolName: string
      /** Pretty-printed tool input (truncated). */
      input: string
      title?: string
      reason?: string
      /** False when no safe always-allow rule can be derived. */
      canAlwaysAllow: boolean
      /** AskUserQuestion: the parsed questions; answer through `respondPermission`'s `answer`. */
      questions?: AskQuestion[]
      /** ExitPlanMode: the plan as Markdown. */
      plan?: string
    }
  | { kind: 'permission_resolved'; requestId: string }

export type SessionEvent = SessionEventBody & { tabId: string }

export interface OpenSessionRequest {
  /** Project folder; must be one the scanner lists. */
  path: string
  /** Resume this session id (same cwd). */
  resumeSessionId?: string
  /** New session on a new branch in its own worktree. Omitted = the saved default. Ignored when resuming. */
  newBranch?: boolean
}

export interface OpenSessionResult {
  tabId: string
  /** Prior transcript when resuming. */
  history: SessionEventBody[]
  worktree?: WorktreeRef
}

/** Part of `window.hub`; see HubApi in ./index. */
export interface SessionsApi {
  sessions: {
    open(req: OpenSessionRequest): Promise<OpenSessionResult>
    send(tabId: string, text: string, images?: ImageUpload[]): Promise<void>
    interrupt(tabId: string): Promise<void>
    setModel(tabId: string, model: string): Promise<void>
    setPermissionMode(tabId: string, mode: PermissionModeId): Promise<void>
    respondPermission(tabId: string, requestId: string, decision: PermissionDecision, answer?: QuestionAnswer): Promise<void>
    /** Override the preset for this session only. */
    setPreset(tabId: string, preset: PresetId): Promise<void>
    /** The preset new sessions of this project start with. */
    projectPreset(path: string): Promise<PresetId>
    setProjectPreset(path: string, preset: PresetId): Promise<void>
    rewindPreview(tabId: string, messageId: string): Promise<RewindPreview>
    /** Back to the moment before the user message `messageId` was sent: chat, files or both. */
    rewind(tabId: string, messageId: string, scope: RewindScope): Promise<void>
    /** Put one file of a "Files changed" card back as it was before that turn. */
    revertFile(tabId: string, changeId: string, path: string): Promise<void>
    close(tabId: string): Promise<void>
    /** Has the user trusted this folder's own `.claude/` settings? New tabs load them only when true. */
    trusted(path: string): Promise<boolean>
    trust(path: string): Promise<void>
    /** Resumable sessions for one project folder, newest first. */
    list(path: string): Promise<SessionIndexEntry[]>
    onEvent(cb: (e: SessionEvent) => void): () => void
  }
}

export const sessionsChannels = {
  sessionOpen: 'session:open',
  sessionSend: 'session:send',
  sessionInterrupt: 'session:interrupt',
  sessionSetModel: 'session:set-model',
  sessionSetPermissionMode: 'session:set-permission-mode',
  sessionRespondPermission: 'session:respond-permission',
  sessionSetPreset: 'session:set-preset',
  sessionProjectPreset: 'session:project-preset',
  sessionSetProjectPreset: 'session:set-project-preset',
  sessionRewindPreview: 'session:rewind-preview',
  sessionRewind: 'session:rewind',
  sessionRevertFile: 'session:revert-file',
  sessionClose: 'session:close',
  sessionList: 'session:list',
  sessionTrusted: 'session:trusted',
  sessionTrust: 'session:trust',
  sessionEvent: 'session:event'
} as const
