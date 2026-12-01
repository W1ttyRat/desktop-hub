import { useEffect, useState } from 'react'
import type { AuthState, PingResult, Project, ThemeId } from '@shared/ipc'
import { AppearancePanel } from '../settings/AppearancePanel'
import { HomeBand } from './HomeBand'
import { AttentionPanel, MascotPanel } from './HomeAside'
import { ProjectGrid } from '../projects/ProjectGrid'
import { NotesTodo } from '../projects/NotesTodo'
import { ProjectPicker } from '../projects/ProjectPicker'
import { DASHBOARD_PANELS, PROJECTS_PANELS, type HomePanelId } from './homePanels'
import { HotkeySettings } from '../settings/HotkeySettings'
import { NotifySettingsPanel } from '../settings/NotifySettingsPanel'
import { OutsideSettingsPanel } from '../settings/OutsideSettingsPanel'
import { PhoneSettingsPanel } from '../settings/PhoneSettingsPanel'
import { PcNotifyPanel } from '../settings/PcNotifyPanel'
import { RoutinesPanel } from '../settings/RoutinesPanel'
import { ReportPanel } from './ReportPanel'
import { UsagePanel } from './UsagePanel'
import { ActivityPanel, StatsPage, TasksStatPanel, UsageSparkPanel } from './StatsPanels'
import type { ReportTarget } from '@shared/notifications/report'
import { HomeNav, loadHomeSection, saveHomeSection, type HomeSection } from './HomeNav'
import { Feat } from '../common/Feat'
import { linksInBrowser, setLinksInBrowser } from '../common/Markdown'
import { PanelGrid } from '../shell/PanelGrid'
import { useShell } from '../shell/shellStore'
import { MascotDebugPanel } from '../../mascot/MascotDebugPanel'
import { GamesPage } from '../../games/GamesPage'
import { SectionCard, SubPage, Toggle } from '../../ui/controls'

interface Props {
  auth: AuthState
  theme: ThemeId | null
  onTheme: (t: ThemeId) => void
  onResetAuth: () => void
  onRunSetup: () => void
  onOpenPage: (project: Project) => void
  onOpenSession: (project: { name: string; path: string }, resumeSessionId?: string, draft?: string) => Promise<void>
  /** Jump to a background task (its tab, or its project page). */
  onOpenTask: (t: { id: string; kind: 'session' | 'script'; path: string }) => void
  /** App asks Home to show a section (report toast click); `n` makes repeated requests distinct. */
  request: { section: HomeSection; n: number } | null
}

/** Home: an icon rail on the left and one focused subpage on the right (projects first, since that is where prompting starts). */
export function HudHome({ auth, theme, onTheme, onResetAuth, onRunSetup, onOpenSession, onOpenPage, onOpenTask, request }: Props): React.JSX.Element {
  const [section, setSection] = useState<HomeSection>(loadHomeSection)
  const shell = useShell()
  const [ping, setPing] = useState<PingResult | null>(null)
  const [busy, setBusy] = useState(false)
  const [linksInHub, setLinksInHub] = useState(linksInBrowser)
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

  const startFromScratch = (d: string): void => {
    setStartError(null)
    setScratchDraft(d)
  }
  const picker = scratchDraft !== null && (
    <ProjectPicker
      title="Start the session in which project?"
      onClose={() => setScratchDraft(null)}
      onPick={(p) => {
        setScratchDraft(null)
        onOpenSession(p, undefined, scratchDraft).catch((e: unknown) => setStartError(e instanceof Error ? e.message : String(e)))
      }}
    />
  )

  /** Any panel can sit on either grid page, so both render from the same list. */
  const panels: Record<HomePanelId, () => React.ReactNode> = {
    band: () => <HomeBand auth={auth} />,
    projects: () => <ProjectGrid onOpenSession={onOpenSession} onOpenPage={onOpenPage} />,
    mascot: () => <MascotPanel onShowReport={() => select('report')} />,
    attention: () => <AttentionPanel onJump={jump} />,
    report: () => <ReportPanel onJump={jump} />,
    routines: () => <RoutinesPanel />,
    usage: () => <UsagePanel />,
    scratch: () => <NotesTodo path={null} onStart={startFromScratch} />,
    'stat-usage': () => <UsageSparkPanel />,
    'stat-activity': () => <ActivityPanel />,
    'stat-tasks': () => <TasksStatPanel />
  }
  const renderPanel = (id: string): React.ReactNode => panels[id as HomePanelId]?.()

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
        {section === 'projects' && <PanelGrid key="projects" page="projects" defs={PROJECTS_PANELS} render={renderPanel} />}
        {section === 'dashboard' && <PanelGrid key="home" page="home" defs={DASHBOARD_PANELS} render={renderPanel} />}
        {(section === 'projects' || section === 'dashboard') && (
          <>
            {startError && <p className="error">{startError}</p>}
            {picker}
          </>
        )}
        {section === 'scratch' && (
          <SubPage title="Scratch list">
            <SectionCard>
              <NotesTodo path={null} onStart={startFromScratch} />
              {startError && <p className="error">{startError}</p>}
              {picker}
            </SectionCard>
          </SubPage>
        )}
        {section === 'prompt' && (
          <SubPage title="Quick prompt hotkey">
            <SectionCard sub="Ctrl+K opens the command palette inside the hub.">
              <HotkeySettings />
            </SectionCard>
          </SubPage>
        )}
        {section === 'alerts' && (
          <SubPage title="Notifications" columns>
            <SectionCard title="Windows toasts">
              <NotifySettingsPanel />
            </SectionCard>
            <SectionCard title="PC notifications">
              <PcNotifyPanel />
            </SectionCard>
            <SectionCard title="Phone">
              <PhoneSettingsPanel />
            </SectionCard>
            <SectionCard title="Claude outside the hub">
              <OutsideSettingsPanel />
            </SectionCard>
          </SubPage>
        )}
        {section === 'report' && (
          <SubPage title="Needs your attention">
            <ReportPanel onJump={jump} />
          </SubPage>
        )}
        {section === 'usage' && (
          <SubPage title="Usage">
            <UsagePanel />
          </SubPage>
        )}
        {section === 'stats' && (
          <SubPage title="Statistics">
            <StatsPage />
          </SubPage>
        )}
        {section === 'routines' && (
          <SubPage title="Routines">
            <RoutinesPanel />
          </SubPage>
        )}
        {section === 'mascot' && <MascotDebugPanel />}
        {section === 'games' && <GamesPage />}
        {section === 'appearance' && <AppearancePanel theme={theme} onTheme={onTheme} />}
        {section === 'settings' && (
          <SubPage title="Link status">
            <SectionCard title="Sign-in">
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
              {ping && (
                <p className={ping.ok ? 'ok' : 'error'}>{ping.ok ? `Claude says: ${ping.text}` : `Failed: ${ping.error}`}</p>
              )}
            </SectionCard>
            <SectionCard title="First-run setup">
              <button className="btn" onClick={onRunSetup}>Run setup again</button>
            </SectionCard>
            <SectionCard title="Links">
              <Toggle
                label="Open links from Claude's replies in the hub's browser tab (instead of the system browser)"
                testId="links-in-browser"
                checked={linksInHub}
                onChange={(v) => {
                  setLinksInBrowser(v)
                  setLinksInHub(v)
                }}
              />
            </SectionCard>
          </SubPage>
        )}
      </div>
      {shell.sides.nav === 'right' && <HomeNav active={section} onSelect={select} />}
    </div>
  )
}
