// The Mascot page card for character packs: import (pick or drop), export a built-in one, remove an installed one.
import { useState } from 'react'
import type { PackImportResult } from '@shared/ipc'
import { LIVE2D_CHARACTERS } from '@shared/mascot/live2d'
import { MAX_NAME_CHARS, type PackInfo } from '@shared/packs/manifest'
import { setCharacter } from '../characters'
import { characterLabel, usePacks } from '../packs'

type Note = { error: boolean; lines: string[] } | null

export function PacksCard(): React.JSX.Element {
  const packs = usePacks()
  const [name, setName] = useState('')
  const [note, setNote] = useState<Note>(null)
  const [busy, setBusy] = useState(false)
  const [over, setOver] = useState(false)
  /** The pack whose Remove button was pressed once. */
  const [confirm, setConfirm] = useState<string | null>(null)

  const run = async (task: () => Promise<Note>): Promise<void> => {
    setBusy(true)
    setNote(null)
    try {
      setNote(await task())
    } catch (e) {
      setNote({ error: true, lines: [e instanceof Error ? e.message : String(e)] })
    } finally {
      setBusy(false)
    }
  }

  const imported = (task: Promise<PackImportResult>): Promise<Note> =>
    task.then((r) => {
      if (r.status === 'canceled') return null
      if (r.status === 'invalid') return { error: true, lines: ['This pack cannot be imported:', ...r.problems] }
      setName('')
      setCharacter(r.pack.id)
      return { error: false, lines: [`Imported ${r.pack.manifest.name}.`] }
    })

  const remove = (p: PackInfo): void => {
    if (confirm !== p.id) {
      setConfirm(p.id)
      return
    }
    setConfirm(null)
    void run(async () => {
      await window.hub.packs.remove(p.id)
      return { error: false, lines: [`Removed ${p.manifest.name}.`] }
    })
  }

  return (
    <div
      className={`mp-packs${over ? ' over' : ''}`}
      data-testid="packs-card"
      onDragOver={(e) => {
        e.preventDefault()
        setOver(true)
      }}
      onDragLeave={() => setOver(false)}
      onDrop={(e) => {
        e.preventDefault()
        setOver(false)
        const file = e.dataTransfer.files[0]
        if (file && !busy) void run(() => imported(window.hub.packs.importFile(file, name)))
      }}
    >
      <p className="ui-sub">A pack adds a Live2D character: a folder or .zip with character.json and its models. Drop one here, or pick it.</p>
      <label className="row">
        Import as
        <input type="text" value={name} maxLength={MAX_NAME_CHARS} placeholder="the pack's own name" data-testid="pack-name" onChange={(e) => setName(e.target.value)} />
      </label>
      <div className="row">
        <button type="button" className="btn" disabled={busy} onClick={() => void run(() => imported(window.hub.packs.import('zip', name)))}>
          Import zip…
        </button>
        <button type="button" className="btn" disabled={busy} onClick={() => void run(() => imported(window.hub.packs.import('folder', name)))}>
          Import folder…
        </button>
      </div>
      {note && (
        <div className={note.error ? 'error' : 'ui-sub'} role="status" data-testid="pack-note">
          {note.lines.map((line, i) => (
            <p key={i}>{line}</p>
          ))}
        </div>
      )}
      {packs.map((p) => (
        <div key={p.id} className="row mp-pack">
          <span>{p.manifest.name}</span>
          <button type="button" className="btn" disabled={busy} data-testid={`pack-remove-${p.id}`} onClick={() => remove(p)} onBlur={() => setConfirm(null)}>
            {confirm === p.id ? 'Press again to remove' : 'Remove'}
          </button>
        </div>
      ))}
      <div className="row">
        <span className="ui-sub">Export a built-in character:</span>
        {LIVE2D_CHARACTERS.map((c) => (
          <button
            key={c}
            type="button"
            className="btn"
            disabled={busy}
            data-testid={`pack-export-${c}`}
            onClick={() => void run(async () => ((await window.hub.packs.export(c)) ? { error: false, lines: [`Exported ${characterLabel(c)}.`] } : null))}
          >
            {characterLabel(c)}
          </button>
        ))}
      </div>
    </div>
  )
}
