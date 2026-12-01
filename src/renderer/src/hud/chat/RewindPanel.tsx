// The "Rewind to here" confirmation: what to restore, what it would change, and what it can't undo.
import { useEffect, useState } from 'react'
import type { RewindPreview, RewindScope } from '@shared/ipc'
import { Frame } from '../common/Frame'

const LABELS: Record<RewindScope, string> = { both: 'Chat and files', chat: 'Chat only', files: 'Files only' }
const SHOWN_FILES = 8

interface Props {
  tabId: string
  messageId: string
  onConfirm: (scope: RewindScope) => void
  onCancel: () => void
}

export function RewindPanel({ tabId, messageId, onConfirm, onCancel }: Props): React.JSX.Element {
  const [preview, setPreview] = useState<RewindPreview | null>(null)
  const [choice, setChoice] = useState<RewindScope>('both')

  useEffect(() => {
    let stale = false
    const failed = (e: unknown): RewindPreview => ({ canRewind: false, files: [], insertions: 0, deletions: 0, error: String(e) })
    void window.hub.sessions
      .rewindPreview(tabId, messageId)
      .catch(failed)
      .then((p) => {
        if (stale) return
        setPreview(p)
        if (!p.canRewind) setChoice('chat')
      })
    return () => {
      stale = true
    }
  }, [tabId, messageId])

  const filesOff = preview !== null && !preview.canRewind

  return (
    <div className="perm-panel" role="alertdialog" aria-label="Rewind">
      <Frame live>
        <div className="perm-head">
          <strong>Rewind to before this message</strong>
        </div>
        <div className="rewind-choices">
          {(Object.keys(LABELS) as RewindScope[]).map((s) => (
            <label key={s}>
              <input
                type="radio"
                name={`rewind-${tabId}`}
                checked={choice === s}
                disabled={filesOff && s !== 'chat'}
                onChange={() => setChoice(s)}
              />
              {LABELS[s]}
            </label>
          ))}
        </div>
        {!preview ? (
          <p className="dim">Checking files…</p>
        ) : !preview.canRewind ? (
          <p className="dim">Files can't be restored: {preview.error ?? 'no checkpoint for this message.'}</p>
        ) : !preview.files.length ? (
          <p className="dim">No file changes to undo.</p>
        ) : (
          <>
            <p className="dim">
              Restoring files changes {preview.files.length} (+{preview.insertions} / -{preview.deletions} lines):
            </p>
            <ul className="rewind-files">
              {preview.files.slice(0, SHOWN_FILES).map((f) => (
                <li key={f}>{f}</li>
              ))}
              {preview.files.length > SHOWN_FILES && <li>and {preview.files.length - SHOWN_FILES} more</li>}
            </ul>
          </>
        )}
        <p className="dim">
          Only edits made with Claude's file tools are restored. Changes made by shell commands, subagents or you, and
          created or removed folders, may stay. {choice !== 'files' && 'Removed messages cannot be brought back here.'}
        </p>
        <div className="perm-actions">
          <button className="btn danger" disabled={!preview} onClick={() => onConfirm(choice)}>
            Rewind
          </button>
          <button className="btn" onClick={onCancel}>
            Cancel
          </button>
        </div>
      </Frame>
    </div>
  )
}
