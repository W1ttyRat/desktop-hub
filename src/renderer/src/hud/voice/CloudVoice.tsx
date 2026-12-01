// Settings for the optional cloud voice (Fish Audio): key, on/off, the voice per character, and the user's own voices.
import { useEffect, useState, useSyncExternalStore } from 'react'
import type { CloudVoiceState } from '@shared/ipc/voice'
import { voicesFor } from '@shared/voice/cloud'
import { isVoiceCharacter } from '@shared/voice/voice'
import { getCharacter, subscribeCharacter } from '../../mascot/characters'

const TEST_LINE = 'Hello. This is how I sound.'
const message = (e: unknown): string => (e instanceof Error ? e.message.replace(/^Error invoking remote method '[^']+': (Error: )?/, '') : String(e))

export function CloudVoice(): React.JSX.Element {
  const character = useSyncExternalStore(subscribeCharacter, getCharacter)
  const [state, setState] = useState<CloudVoiceState | null>(null)
  const [key, setKey] = useState('')
  const [name, setName] = useState('')
  const [source, setSource] = useState('')
  const [transcript, setTranscript] = useState('')
  const [note, setNote] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)

  useEffect(() => void window.hub.voice.cloud.get().then(setState), [])

  /** Runs one call and shows its result or its error. */
  const run = async (fn: () => Promise<CloudVoiceState | null>, ok?: () => void): Promise<void> => {
    setNote(null)
    setBusy(true)
    try {
      const next = await fn()
      if (next) {
        setState(next)
        ok?.()
      }
    } catch (e) {
      setNote(message(e))
    }
    setBusy(false)
  }

  if (!state) return <span className="dim">Loading…</span>
  const { settings: s, hasKey } = state
  const mine = isVoiceCharacter(character) ? character : null
  const options = mine ? voicesFor(mine, s.customs) : []
  const chosen = mine ? (options.find((v) => v.id === s.choice[mine]) ?? options[0]) : null

  return (
    <details className="cloud-voice">
      <summary className="dim">Cloud voice (Fish Audio){s.enabled && hasKey ? ': on' : ''}</summary>
      <div className="col" style={{ gap: 8, paddingTop: 8 }}>
        <p className="dim">
          Optional, more expressive. Each reply is sent to Fish Audio to be spoken (free model, your own account), so it needs internet. Without a key or when
          it fails, the offline voices are used.
        </p>
        <div className="row" style={{ gap: 8 }}>
          <input
            type="password"
            placeholder={hasKey ? 'Key saved. Paste a new one to replace it' : 'Fish Audio API key'}
            value={key}
            onChange={(e) => setKey(e.target.value)}
            autoComplete="off"
            spellCheck={false}
          />
          <button className="btn" disabled={busy || !key.trim()} onClick={() => void run(() => window.hub.voice.cloud.setKey(key), () => setKey(''))}>
            Save key
          </button>
          {hasKey && (
            <button className="btn" disabled={busy} onClick={() => void run(() => window.hub.voice.cloud.setKey(null))}>
              Remove key
            </button>
          )}
        </div>
        <label className="row dim">
          <input type="checkbox" checked={s.enabled} disabled={busy || !hasKey} onChange={(e) => void run(() => window.hub.voice.cloud.setEnabled(e.target.checked))} />
          Use the cloud voice
        </label>
        {mine ? (
          <div className="row" style={{ gap: 8 }}>
            <select
              value={chosen?.id ?? ''}
              disabled={busy}
              onChange={(e) => void run(() => window.hub.voice.cloud.choose(mine, e.target.value))}
              aria-label="Voice for this character"
            >
              {options.map((v) => (
                <option key={v.id} value={v.id}>
                  {v.label}
                </option>
              ))}
            </select>
            <button className="btn" disabled={busy || !hasKey} onClick={() => void window.hub.voice.speak(TEST_LINE, mine).catch((e) => setNote(message(e)))}>
              Test
            </button>
          </div>
        ) : (
          <span className="dim">Cloud voices are for Shard, Volt and Nyx.</span>
        )}
        <div className="col" style={{ gap: 6 }}>
          <span className="dim">Add your own voice (Fish voice id or link, or a recording you have the right to use)</span>
          <input className="search" placeholder="Name" maxLength={40} value={name} onChange={(e) => setName(e.target.value)} />
          <input className="search" placeholder="Voice id or fish.audio link" value={source} onChange={(e) => setSource(e.target.value)} spellCheck={false} />
          <div className="row" style={{ gap: 8 }}>
            <button
              className="btn"
              disabled={busy || !source.trim()}
              onClick={() => void run(() => window.hub.voice.cloud.addById(name, source), () => setSource(''))}
            >
              Add by id
            </button>
          </div>
          <input
            className="search"
            placeholder="What the recording says (optional, helps quality)"
            maxLength={1000}
            value={transcript}
            onChange={(e) => setTranscript(e.target.value)}
          />
          <div className="row" style={{ gap: 8 }}>
            <button
              className="btn"
              disabled={busy || !hasKey}
              title="Uploads the recording to your Fish Audio account as a private voice"
              onClick={() => void run(() => window.hub.voice.cloud.addFromFile(name, transcript), () => setTranscript(''))}
            >
              Upload a recording…
            </button>
          </div>
        </div>
        {s.customs.length > 0 && (
          <ul className="col" style={{ gap: 4, listStyle: 'none', margin: 0, padding: 0 }}>
            {s.customs.map((v) => (
              <li key={v.id} className="row" style={{ gap: 8 }}>
                <span>{v.label}</span>
                <button className="btn" disabled={busy} onClick={() => void run(() => window.hub.voice.cloud.remove(v.id))}>
                  Remove
                </button>
              </li>
            ))}
          </ul>
        )}
        {note && <span className="error">{note}</span>}
      </div>
    </details>
  )
}
