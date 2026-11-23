import { useState } from 'react'
import type { AuthState, PingResult, Project } from '@shared/ipc'
import { ProjectGrid } from './ProjectGrid'
import { NotesTodo } from './NotesTodo'
import { ProjectPicker } from './ProjectPicker'
import { HotkeySettings } from './HotkeySettings'
import { NotifySettingsPanel } from './NotifySettingsPanel'
import { PcNotifyPanel } from './PcNotifyPanel'
import { RoutinesPanel } from './RoutinesPanel'
import { HomeNav, loadHomeSection, saveHomeSection, type HomeSection } from './HomeNav'
import { MascotDebugPanel } from '../mascot/MascotDebugPanel'

interface Props {
  auth: AuthState
  onResetAuth: () => void
  onOpenPage: (project: Project) => void
  onOpenSession: (project: { name: string; path: string }, resumeSessionId?: string, draft?: string) => Promise<void>
}

/** Home: an icon rail on the left and one focused subpage on the right (projects first, since that is where prompting starts). */
export function HudHome({ auth, onResetAuth, onOpenSession, onOpenPage }: Props): React.JSX.Element {
  const [section, setSection] = useState<HomeSection>(loadHomeSection)
  const [ping, setPing] = useState<PingResult | null>(null)
  const [busy, setBusy] = useState(false)
  /** Scratch item waiting for a project choice. */
  const [scratchDraft, setScratchDraft] = useState<string | null>(null)
  const [startError, setStartError] = useState<string | null>(null)

  const select = (s: HomeSection): void => {
    saveHomeSection(s)
    setSection(s)
  }

  const test = async (): Promise<void> => {
    setBusy(true)
    setPing(null)
    setPing(await window.hub.auth.ping())
    setBusy(false)
  }

  return (
    <div className="home">
      <HomeNav active={section} onSelect={select} />
      <div className="home-page">
        {section === 'projects' && <ProjectGrid onOpenSession={onOpenSession} onOpenPage={onOpenPage} />}
        {section === 'scratch' && (
          <section className="panel">
            <h1 className="panel-title">Scratch list</h1>
            <NotesTodo path={null} onStart={(d) => (setStartError(null), setScratchDraft(d))} />
            {startError && <p className="error">{startError}</p>}
            {scratchDraft !== null && (
              <ProjectPicker
                title="Start the session in which project?"
                onClose={() => setScratchDraft(null)}
                onPick={(p) => {
                  setScratchDraft(null)
                  onOpenSession(p, undefined, scratchDraft).catch((e: unknown) => setStartError(e instanceof Error ? e.message : String(e)))
                }}
              />
            )}
          </section>
        )}
        {section === 'prompt' && (
          <section className="panel">
            <h1 className="panel-title">Quick prompt hotkey</h1>
            <p className="dim">Ctrl+K opens the command palette inside the hub.</p>
            <HotkeySettings />
          </section>
        )}
        {section === 'alerts' && (
          <section className="panel">
            <h1 className="panel-title">Notifications</h1>
            <NotifySettingsPanel />
            <h2 className="panel-title">PC notifications</h2>
            <PcNotifyPanel />
          </section>
        )}
        {section === 'routines' && (
          <section className="panel">
            <h1 className="panel-title">Routines</h1>
            <RoutinesPanel />
          </section>
        )}
        {section === 'mascot' && <MascotDebugPanel />}
        {section === 'settings' && (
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
        )}
      </div>
    </div>
  )
}
