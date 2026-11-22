import { useState } from 'react'
import type { AuthState, PingResult } from '@shared/ipc'

interface Props {
  auth: AuthState
  onResetAuth: () => void
}

/** Phase 1 placeholder home: connection status + test. Project grid arrives in phase 2. */
export function HudHome({ auth, onResetAuth }: Props): React.JSX.Element {
  const [ping, setPing] = useState<PingResult | null>(null)
  const [busy, setBusy] = useState(false)

  const test = async (): Promise<void> => {
    setBusy(true)
    setPing(null)
    setPing(await window.hub.auth.ping())
    setBusy(false)
  }

  return (
    <div className="home">
      <section className="panel">
        <h1 className="panel-title">Link status</h1>
        <p>
          Signed in with: <strong>{auth.mode === 'api-key' ? 'API key' : 'this PC\'s Claude Code login'}</strong>
        </p>
        <div className="row">
          <button className="btn primary" disabled={busy} onClick={() => void test()}>
            {busy ? 'Pinging Claude…' : 'Test connection'}
          </button>
          <button className="btn" onClick={onResetAuth}>
            Change sign-in
          </button>
        </div>
        {ping && (
          <p className={ping.ok ? 'ok' : 'error'}>{ping.ok ? `Claude says: ${ping.text}` : `Failed: ${ping.error}`}</p>
        )}
      </section>
      <section className="panel placeholder">
        <h1 className="panel-title">Projects</h1>
        <p className="dim">Project grid arrives in phase 2.</p>
      </section>
    </div>
  )
}
