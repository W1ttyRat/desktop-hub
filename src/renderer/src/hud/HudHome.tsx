import { useEffect, useState } from 'react'
import type { AuthState, PingResult, Project, ThemeId } from '@shared/ipc'
import { AppearancePanel } from './AppearancePanel'
import { ProjectGrid } from './ProjectGrid'
import { HomeBand } from './HomeBand'
import { HomeAside } from './HomeAside'
import { NotesTodo } from './NotesTodo'
import { ProjectPicker } from './ProjectPicker'
import { HotkeySettings } from './HotkeySettings'
import { NotifySettingsPanel } from './NotifySettingsPanel'
import { PhoneSettingsPanel } from './PhoneSettingsPanel'
import { PcNotifyPanel } from './PcNotifyPanel'
import { RoutinesPanel } from './RoutinesPanel'
import { ReportPanel } from './ReportPanel'
import { UsagePanel } from './UsagePanel'
import { ActivityPanel, StatsPage, TasksStatPanel, UsageSparkPanel } from './StatsPanels'
import type { ReportTarget } from '@shared/report'
import { HomeNav, loadHomeSection, saveHomeSection, type HomeSection } from './HomeNav'
import { Feat } from './Feat'
import { linksInBrowser, setLinksInBrowser } from './Markdown'
import { PanelGrid } from './PanelGrid'
import { SideArea } from './SideArea'
import { updateShell, useShell } from './shellStore'
import type { PanelDef } from '@shared/layout'
import { MascotDebugPanel } from '../mascot/MascotDebugPanel'

const DASH_PANELS: PanelDef[] = [
  { id: 'report', title: 'Needs your attention', x: 0, y: 0, w: 6, h: 8, minW: 3, minH: 4 },
  { id: 'routines', title: 'Routines', x: 6, y: 0, w: 6, h: 8, minW: 3, minH: 4 },
  { id: 'usage', title: 'Usage', x: 0, y: 8, w: 7, h: 10, minW: 4, minH: 5 },
  { id: 'scratch', title: 'Scratch list', x: 7, y: 8, w: 5, h: 10, minW: 3, minH: 5 },
  { id: 'stat-usage', title: 'Usage trend', x: 0, y: 18, w: 4, h: 8, minW: 3, minH: 5 },
  { id: 'stat-activity', title: 'Activity', x: 4, y: 18, w: 4, h: 8, minW: 3, minH: 4 },
  { id: 'stat-tasks', title: 'Tasks summary', x: 8, y: 18, w: 4, h: 8, minW: 3, minH: 5 }
]

interface Props {
  auth: AuthState
  theme: ThemeId | null
  onTheme: (t: ThemeId) => void
  onResetAuth: () => void
  onOpenPage: (project: Project) => void
  onOpenSession: (project: { name: string; path: string }, resumeSessionId?: string, draft?: string) => Promise<void>
  /** Jump to a background task (its tab, or its project page). */
  onOpenTask: (t: { id: string; kind: 'session' | 'script'; path: string }) => void
  /** App asks Home to show a section (report toast click); `n` makes repeated requests distinct. */
  request: { section: HomeSection; n: number } | null
}

/** Home: an icon rail on the left and one focused subpage on the right (projects first, since that is where prompting starts). */
export function HudHome({ auth, theme, onTheme, onResetAuth, onOpenSession, onOpenPage, onOpenTask, request }: Props): React.JSX.Element {
  const [section, setSection] = useState<HomeSection>(loadHomeSection)
  const shell = useShell()
  const [ping, setPing] = useState<PingResult | null>(null)
  const [busy, setBusy] = useState(false)
  /** Scratch item waiting for a project choice. */
  const [scratchDraft, setScratchDraft] = useState<string | null>(null)
  const [startError, setStartError] = useState<string | null>(null)

  const select = (s: HomeSection): void => {
    saveHomeSection(s)
    setSection(s)
  }
  useEffect(() => {
    if (request) select(request.section)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [request])

  const jump = (t: ReportTarget): void => {
    if (t.kind === 'task') return onOpenTask({ id: t.id, kind: t.taskKind, path: t.path })
    if (t.kind === 'home') return select(t.section)
    void window.hub.projects.list().then((ps) => {
      const p = ps.find((x) => x.path.toLowerCase() === t.path.toLowerCase())
      if (p) onOpenPage(p)
    })
  }

  const test = async (): Promise<void> => {
    setBusy(true)
    setPing(null)
    setPing(await window.hub.auth.ping())
    setBusy(false)
  }

  return (
    <div className="home">
      {shell.sides.nav === 'left' && <HomeNav active={section} onSelect={select} />}
      <div className="home-page">
        {section === 'projects' &&
          (shell.collapsed.band ? (
            <button className="btn small area-show" data-testid="show-band" onClick={() => updateShell({ collapsed: { ...shell.collapsed, band: false } })}>
              Show header band
            </button>
          ) : (
            <HomeBand auth={auth} />
          ))}
        {section === 'projects' && (
          <SideArea area="aside" label="side panel" className="home-cols" side={<HomeAside onJump={jump} onShowReport={() => select('report')} />}>
            <ProjectGrid onOpenSession={onOpenSession} onOpenPage={onOpenPage} />
          </SideArea>
        )}
        {section === 'dashboard' && (
          <PanelGrid
            page="home"
            defs={DASH_PANELS}
            render={(id) => (
              <>
                {id === 'report' && <ReportPanel onJump={jump} />}
                {id === 'routines' && <RoutinesPanel />}
                {id === 'usage' && <UsagePanel />}
                {id === 'stat-usage' && <UsageSparkPanel />}
                {id === 'stat-activity' && <ActivityPanel />}
                {id === 'stat-tasks' && <TasksStatPanel />}
                {id === 'scratch' && <NotesTodo path={null} onStart={(d) => (setStartError(null), setScratchDraft(d))} />}
              </>
            )}
          />
        )}
        {section === 'dashboard' && startError && <p className="error">{startError}</p>}
        {section === 'dashboard' && scratchDraft !== null && (
          <ProjectPicker
            title="Start the session in which project?"
            onClose={() => setScratchDraft(null)}
            onPick={(p) => {
              setScratchDraft(null)
              onOpenSession(p, undefined, scratchDraft).catch((e: unknown) => setStartError(e instanceof Error ? e.message : String(e)))
            }}
          />
        )}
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
            <h2 className="panel-title">Phone</h2>
            <PhoneSettingsPanel />
          </section>
        )}
        {section === 'report' && (
          <section className="panel">
            <h1 className="panel-title">Needs your attention</h1>
            <ReportPanel onJump={jump} />
          </section>
        )}
        {section === 'usage' && (
          <section className="panel">
            <h1 className="panel-title">Usage</h1>
            <UsagePanel />
          </section>
        )}
        {section === 'stats' && (
          <section className="panel">
            <h1 className="panel-title">Statistics</h1>
            <StatsPage />
          </section>
        )}
        {section === 'routines' && (
          <section className="panel">
            <h1 className="panel-title">Routines</h1>
            <RoutinesPanel />
          </section>
        )}
        {section === 'mascot' && <MascotDebugPanel />}
        {section === 'appearance' && <AppearancePanel theme={theme} onTheme={onTheme} />}
        {section === 'settings' && (
          <section className="panel">
            <h1 className="panel-title">Link status</h1>
            <p>
              Signed in with: <strong>{auth.mode === 'api-key' ? 'API key' : 'this PC\'s Claude Code login'}</strong>
            </p>
            <div className="row">
              <button className="btn primary" disabled={busy} onClick={() => void test()}>
                <Feat id="connection-test">{busy ? 'Pinging Claude…' : 'Test connection'}</Feat>
              </button>
              <button className="btn" onClick={onResetAuth}>
                Change sign-in
              </button>
            </div>
            <label className="row check">
              <input
                type="checkbox"
                data-testid="links-in-browser"
                defaultChecked={linksInBrowser()}
                onChange={(e) => setLinksInBrowser(e.target.checked)}
              />
              Open links from Claude's replies in the hub's browser tab (instead of the system browser)
            </label>
            {ping && (
              <p className={ping.ok ? 'ok' : 'error'}>{ping.ok ? `Claude says: ${ping.text}` : `Failed: ${ping.error}`}</p>
            )}
          </section>
        )}
      </div>
      {shell.sides.nav === 'right' && <HomeNav active={section} onSelect={select} />}
    </div>
  )
}
