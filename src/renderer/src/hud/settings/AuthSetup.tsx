import { useState } from 'react'
import type { AuthState } from '@shared/ipc'
import { LocalLoginOption } from './LocalLoginOption'

interface Props {
  state: AuthState
  onDone: (s: AuthState) => void
}

export function AuthSetup({ state, onDone }: Props): React.JSX.Element {
  const [key, setKey] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)

  const saveKey = async (): Promise<void> => {
    setBusy(true)
    setError(null)
    try {
      onDone(await window.hub.auth.choose({ mode: 'api-key', apiKey: key }))
    } catch (e) {
      setError(e instanceof Error ? e.message.replace(/^Error invoking remote method '[^']+': (Error: )?/, '') : String(e))
    } finally {
      setKey('')
      setBusy(false)
    }
  }

  return (
    <section className="panel auth-setup">
      <h1 className="panel-title">Sign in to Claude</h1>
      <p className="dim">Choose how Desktop Hub talks to Claude. You can change this later.</p>

      <div className="auth-option">
        <h2>Anthropic API key</h2>
        <p className="dim">Stored encrypted on this PC with Windows' data protection. Never leaves this machine except to call the API.</p>
        <div className="row">
          <input
            type="password"
            autoComplete="off"
            spellCheck={false}
            placeholder="Paste your API key"
            value={key}
            onChange={(e) => setKey(e.target.value)}
          />
          <button className="btn primary" disabled={busy || key.trim().length === 0} onClick={() => void saveKey()}>
            Use API key
          </button>
        </div>
      </div>

      {__ALLOW_LOCAL_LOGIN__ && state.localLoginAvailable && (
        <LocalLoginOption onDone={onDone} onError={setError} />
      )}

      {error && <p className="error">{error}</p>}
    </section>
  )
}
