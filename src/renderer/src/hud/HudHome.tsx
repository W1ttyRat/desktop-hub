import { useState } from 'react'
import type { AuthState, PingResult, Project } from '@shared/ipc'
import { ProjectGrid } from './ProjectGrid'
import { NotesTodo } from './NotesTodo'
import { HotkeySettings } from './HotkeySettings'
import { NotifySettingsPanel } from './NotifySettingsPanel'
import { PcNotifyPanel } from './PcNotifyPanel'
import { RoutinesPanel } from './RoutinesPanel'
import { MascotDebugPanel } from '../mascot/MascotDebugPanel'

interface Props {
  auth: AuthState
  onResetAuth: () => void
  onOpenPage: (project: Project) => void
  onOpenSession: (project: { name: string; path: string }, resumeSessionId?: string) => Promise<void>
}

/** Home: connection status + test, and the project grid. */
export function HudHome({ auth, onResetAuth, onOpenSession, onOpenPage }: Props): React.JSX.Element {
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
      <section className="panel">
        <h1 className="panel-title">Scratch list</h1>
        <NotesTodo path={null} />
      </section>
      <section className="panel">
        <h1 className="panel-title">Quick prompt hotkey</h1>
        <p className="dim">Ctrl+K opens the command palette inside the hub.</p>
        <HotkeySettings />
      </section>
      <section className="panel">
        <h1 className="panel-title">Notifications</h1>
        <NotifySettingsPanel />
        <h2 className="panel-title">PC notifications</h2>
        <PcNotifyPanel />
      </section>
      <section className="panel">
        <h1 className="panel-title">Routines</h1>
        <RoutinesPanel />
      </section>
      <MascotDebugPanel />
      <ProjectGrid onOpenSession={onOpenSession} onOpenPage={onOpenPage} />
    </div>
  )
}
