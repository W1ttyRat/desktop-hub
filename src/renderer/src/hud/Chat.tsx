import { useEffect, useMemo, useRef, useState } from 'react'
import type { ChatItem, ChatState } from './chatState'
import { PERMISSION_MODE_IDS, type PermissionModeId } from '@shared/ipc'
import { Markdown } from './Markdown'
import { PermissionPanel } from './PermissionPanel'
import { VoiceControls } from './VoiceControls'

const MODE_LABEL: Record<PermissionModeId, string> = {
  default: 'Ask (default)',
  acceptEdits: 'Accept edits',
  plan: 'Plan (no changes)',
  auto: 'Auto (classifier)',
  dontAsk: "Don't ask (deny unless allowed)",
  bypassPermissions: 'Bypass permissions'
}

interface Props {
  tabId: string
  chat: ChatState
  visible: boolean
  /** Prefilled composer text (from a note or todo); never sent automatically. */
  initialDraft?: string
}

function ToolCall({ item }: { item: Extract<ChatItem, { kind: 'tool' }> }): React.JSX.Element {
  return (
    <details className={`tool${item.result?.isError ? ' bad' : ''}`}>
      <summary>
        <span className="tool-name">{item.name}</span>
        <span className="dim">{item.result ? (item.result.isError ? ' · failed' : ' · done') : ' · running…'}</span>
      </summary>
      <pre className="tool-body">{item.input}</pre>
      {item.result && <pre className="tool-body result">{item.result.text || '(no output)'}</pre>}
    </details>
  )
}

export function Chat({ tabId, chat, visible, initialDraft }: Props): React.JSX.Element {
  const [text, setText] = useState(initialDraft ?? '')
  const composer = useRef<HTMLTextAreaElement>(null)
  const [error, setError] = useState<string | null>(null)
  const endRef = useRef<HTMLDivElement>(null)
  const busy = chat.status === 'running' || chat.status === 'starting'
  const dead = chat.status === 'closed' || chat.status === 'error'

  // A prefilled draft gets focus with the caret at the end, ready to edit and send.
  useEffect(() => {
    const el = composer.current
    if (!initialDraft || !el) return
    el.focus()
    el.setSelectionRange(el.value.length, el.value.length)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  useEffect(() => {
    if (visible) endRef.current?.scrollIntoView({ block: 'end' })
  }, [chat.items.length, visible])

  const suggestions = useMemo(() => {
    const m = /^\/(\S*)$/.exec(text)
    if (!m) return []
    const q = m[1].toLowerCase()
    return chat.commands.filter((c) => c.name.toLowerCase().startsWith(q)).slice(0, 8)
  }, [text, chat.commands])

  const attempt = (op: Promise<void>): void => {
    setError(null)
    op.catch((e: unknown) => setError(e instanceof Error ? e.message : String(e)))
  }

  const send = (): void => {
    if (!text.trim() || dead) return
    attempt(window.hub.sessions.send(tabId, text))
    setText('')
  }

  return (
    <section className="chat" hidden={!visible}>
      <div className="chat-bar">
        <label className="row">
          <span className="dim">Model</span>
          <select
            className="select"
            value={chat.model ?? ''}
            disabled={chat.models.length === 0}
            onChange={(e) => attempt(window.hub.sessions.setModel(tabId, e.target.value))}
          >
            {chat.model && !chat.models.some((m) => m.value === chat.model) && <option value={chat.model}>{chat.model}</option>}
            {chat.models.map((m) => (
              <option key={m.value} value={m.value}>
                {m.displayName}
              </option>
            ))}
          </select>
        </label>
        <label className="row">
          <span className="dim">Mode</span>
          <select
            className="select"
            value={chat.mode}
            disabled={dead}
            onChange={(e) => {
              const mode = e.target.value as PermissionModeId
              if (
                mode === 'bypassPermissions' &&
                !window.confirm('Bypass permissions lets Claude run any tool without asking. Continue?')
              )
                return
              attempt(window.hub.sessions.setPermissionMode(tabId, mode))
            }}
          >
            {PERMISSION_MODE_IDS.map((m) => (
              <option key={m} value={m}>
                {MODE_LABEL[m]}
              </option>
            ))}
          </select>
        </label>
        <span className="dim" title="Cumulative cost of this session (estimate)">
          Cost ${chat.costUsd.toFixed(4)}
        </span>
        <span className={`status-pill ${chat.status}`}>{chat.status}</span>
      </div>

      {chat.mode === 'bypassPermissions' && (
        <div className="bypass-banner" role="alert">
          ⚠ Bypass permissions is ON — Claude runs every tool without asking.
        </div>
      )}

      <div className="chat-log">
        {chat.items.length === 0 && <p className="dim">Say something, or type / for commands.</p>}
        {chat.items.map((i) =>
          i.kind === 'user' ? (
            <div key={i.id} className="msg user">
              {i.text}
            </div>
          ) : i.kind === 'text' ? (
            <div key={i.id} className="msg claude">
              <Markdown text={i.text} />
            </div>
          ) : i.kind === 'notice' ? (
            <p key={i.id} className="notice">
              {i.text}
            </p>
          ) : (
            <ToolCall key={i.id} item={i} />
          )
        )}
        {busy && chat.status === 'running' && <p className="dim thinking">Claude is working…</p>}
        {chat.status === 'error' && <p className="error">Session error: {chat.error ?? 'unknown'}</p>}
        {chat.status === 'closed' && <p className="error">The Claude process ended. Close this tab and open a new one.</p>}
        <div ref={endRef} />
      </div>

      {chat.pending[0] && (
        <PermissionPanel
          request={chat.pending[0]}
          queued={chat.pending.length - 1}
          onDecide={(requestId, decision) => attempt(window.hub.sessions.respondPermission(tabId, requestId, decision))}
        />
      )}
      {error && <p className="error chat-error">{error}</p>}
      <VoiceControls
        disabled={dead}
        onTranscript={(spoken) => {
          setError(null)
          attempt(window.hub.sessions.send(tabId, spoken))
        }}
      />
      <div className="chat-input">
        {suggestions.length > 0 && (
          <ul className="cmd-list" role="listbox">
            {suggestions.map((c) => (
              <li key={c.name}>
                <button className="cmd" onClick={() => setText(`/${c.name} `)}>
                  <strong>/{c.name}</strong> <span className="dim">{c.argumentHint}</span>
                  <span className="dim cmd-desc">{c.description}</span>
                </button>
              </li>
            ))}
          </ul>
        )}
        <textarea
          ref={composer}
          className="composer"
          rows={initialDraft && text === initialDraft ? Math.min(8, Math.max(2, text.split(/\r?\n/).length)) : 2}
          value={text}
          disabled={dead}
          placeholder="Message Claude…  (Enter to send, Shift+Enter for a new line)"
          onChange={(e) => setText(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) {
              e.preventDefault()
              send()
            }
          }}
        />
        {chat.status === 'running' ? (
          <button className="btn danger" onClick={() => attempt(window.hub.sessions.interrupt(tabId))}>
            Stop
          </button>
        ) : (
          <button className="btn primary" disabled={!text.trim() || dead} onClick={send}>
            Send
          </button>
        )}
      </div>
    </section>
  )
}
