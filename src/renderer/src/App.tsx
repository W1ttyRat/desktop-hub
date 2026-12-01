import { useCallback, useEffect, useRef, useState } from 'react'
import type { AuthState, Project, ThemeId } from '@shared/ipc'
import { applyTheme } from './theme/themes'
import { watchAppearance } from './theme/appearance'
import { TitleBar } from './hud/shell/TitleBar'
import { AuthSetup } from './hud/settings/AuthSetup'
import { FirstRun } from './hud/FirstRun'
import { HudHome } from './hud/home/HudHome'
import type { HomeSection } from './hud/home/HomeNav'
import { Tabs } from './hud/shell/Tabs'
import { BrowserTab } from './hud/shell/BrowserTab'
import { useBrowserTabs } from './hud/shell/useBrowserTabs'
import { ProjectPage } from './hud/projects/ProjectPage'
import { Chat } from './hud/chat/Chat'
import { ProjectPicker } from './hud/projects/ProjectPicker'
import { TOGGLE_SWITCHER_EVENT } from './hud/sessions/SessionSwitcher'
import { TOGGLE_TERMINAL_EVENT } from './hud/terminal/ChatTerminal'
import { emptyChat } from './hud/chat/chatState'
import { useSessions } from './hud/sessions/useSessions'
import { useMascotHost } from './mascot/useMascotHost'
import { useVoiceReplies } from './hud/voice/useVoiceReplies'
import { useWakeWord } from './hud/voice/wakeWord'
import { CommandPalette } from './hud/shell/CommandPalette'
import { TasksDrawer } from './hud/shell/TasksDrawer'
import { RoamLayer } from './mascot/RoamLayer'
import { HudBreakCard } from './mascot/HudBreakCard'
import { mascotDirector } from './mascot/director'
import { dayKey } from '@shared/metrics/usage'
import { emitWatch, roamGoTo } from './mascot/watchBus'
import type { AskAction } from '@shared/mascot/ask'
import { pathKey, type Task } from '@shared/notifications/tasks'
import { BootSequence } from './hud/shell/BootSequence'
import { useMotion } from './hud/shell/useMotion'
import { watchShell } from './hud/shell/shellStore'
import { isTerminalShortcut } from '@shared/ui/shell'
import { useAlertGlitch } from './hud/shell/useAlertGlitch'
import { shouldBoot } from './hud/shell/motion'

/** The boot sequence plays once per window open (module scope: a remount of App does not replay it). */
let bootPlayed = false

export function App(): React.JSX.Element {
  const [theme, setTheme] = useState<ThemeId | null>(null)
  const [auth, setAuth] = useState<AuthState | null>(null)
  // null until read; true = show the first-run setup.
  const [firstRun, setFirstRun] = useState<boolean | null>(null)
  const [page, setPage] = useState<Project | null>(null)
  const [palette, setPalette] = useState(false)
  const [tasksOpen, setTasksOpen] = useState(false)
  const [picker, setPicker] = useState(false)
  const [homeRequest, setHomeRequest] = useState<{ section: HomeSection; n: number } | null>(null)
  const sessions = useSessions()
  const browser = useBrowserTabs()
  useMascotHost()
  useVoiceReplies(sessions.active)
  const motion = useMotion()
  const glitch = useAlertGlitch()
  const [booting, setBooting] = useState(() => shouldBoot({ startup: window.hub.launch.startup, motion, played: bootPlayed }))

  useEffect(() => {
    void window.hub.theme.get().then((t) => {
      applyTheme(t)
      setTheme(t)
    })
    void window.hub.auth.getState().then(setAuth)
    void window.hub.firstRun.isDone().then((done) => setFirstRun(!done), () => setFirstRun(false))
  }, [])

  const finishFirstRun = (): void => {
    setFirstRun(false)
    void window.hub.firstRun.setDone(true)
  }

  useEffect(watchAppearance, [])
  useEffect(watchShell, [])

  const changeTheme = (t: ThemeId): void => {
    applyTheme(t)
    setTheme(t)
    void window.hub.theme.set(t)
  }

  // Ctrl+K toggles the palette (capture phase: works while a chat box or terminal has focus).
  useEffect(() => {
    const onKey = (e: KeyboardEvent): void => {
      if ((e.ctrlKey || e.metaKey) && !e.altKey && !e.shiftKey && e.key.toLowerCase() === 'k') {
        e.preventDefault()
        e.stopPropagation()
        setPalette((p) => !p)
      }
    }
    window.addEventListener('keydown', onKey, true)
    return () => window.removeEventListener('keydown', onKey, true)
  }, [])

  // New session in the active tab's project; from Home or a project-less tab, ask which project first.
  const newSession = useCallback((): void => {
    const s = live.current
    const tab = s.tabs.find((t) => t.tabId === s.active)
    if (tab) void s.open({ name: tab.name, path: tab.path }).catch(() => undefined)
    else setPicker(true)
  }, [])

  // Ctrl+N: new session in this project. Ctrl+J: Sessions popover. Ctrl+`: terminal drawer.
  // Only inside a chat; a focused terminal keeps Ctrl+N and Ctrl+J.
  useEffect(() => {
    const onKey = (e: KeyboardEvent): void => {
      if (!(e.ctrlKey || e.metaKey) || e.altKey || e.shiftKey || live.current.active === null) return
      const drawer = isTerminalShortcut(e)
      const k = e.key.toLowerCase()
      if (!drawer && ((k !== 'n' && k !== 'j') || (e.target as Element).closest?.('.term-host'))) return
      e.preventDefault()
      e.stopPropagation()
      if (drawer) window.dispatchEvent(new Event(TOGGLE_TERMINAL_EVENT))
      else if (k === 'n') newSession()
      else window.dispatchEvent(new Event(TOGGLE_SWITCHER_EVENT))
    }
    window.addEventListener('keydown', onKey, true)
    return () => window.removeEventListener('keydown', onKey, true)
  }, [newSession])

  // Prompt from the global quick window: continue the open tab for that project, else start a session.
  const live = useRef(sessions)
  live.current = sessions

  // Phase 71: a sentence said after the wake word goes to the open session, or the one open last.
  const lastTab = useRef<string | null>(null)
  if (sessions.active !== null) lastTab.current = sessions.active
  useWakeWord(auth !== null && auth.mode !== null, async (text) => {
    const s = live.current
    const tabId = s.active ?? s.tabs.find((t) => t.tabId === lastTab.current)?.tabId ?? s.tabs.at(-1)?.tabId
    if (!tabId) throw new Error(`Open a session first. Not sent: "${text}"`)
    await window.hub.sessions.send(tabId, text)
  })
  const onQuickPrompt = useCallback(async (path: string, text: string): Promise<void> => {
    const s = live.current
    const key = (p: string): string => p.replace(/[\\/]+$/, '').toLowerCase()
    const tab = s.tabs.find((t) => key(t.path) === key(path))
    if (tab) {
      s.setActive(tab.tabId)
      await window.hub.sessions.send(tab.tabId, text)
      return
    }
    const name = path.split(/[\\/]/).filter(Boolean).pop() ?? path
    const tabId = await s.openTab({ name, path })
    await window.hub.sessions.send(tabId, text)
  }, [])
  useEffect(
    () =>
      window.hub.quick.onPrompt((r) => {
        setPage(null)
        onQuickPrompt(r.path, r.text).catch(() => undefined)
      }),
    [onQuickPrompt]
  )

  // Jump to a task: a session goes to its tab, a script to its project page. Also used by toast clicks.
  const openTask = useCallback(async (t: Pick<Task, 'id' | 'kind' | 'path'>): Promise<void> => {
    const s = live.current
    if (t.kind === 'session' && s.tabs.some((x) => x.tabId === t.id)) {
      s.setActive(t.id)
      return
    }
    const project = (await window.hub.projects.list()).find((p) => pathKey(p.path) === pathKey(t.path))
    if (!project) return
    s.setActive(null)
    setPage(project)
  }, [])
  useEffect(() => window.hub.tasks.onFocus((f) => void openTask(f)), [openTask])

  // Phase 31: the mascot may mention a record / spike cost day, at most once a day (after usage changes).
  useEffect(() => {
    let timer: ReturnType<typeof setTimeout> | undefined
    const check = (): void => {
      void window.hub.stats.get({ days: 30, project: null }).then((s) => {
        if (!s.notable) return
        const today = dayKey(Date.now())
        let last: string | null = null
        try { last = localStorage.getItem('stats.notableDay') } catch { /* no storage */ }
        if (last === today || !mascotDirector.statRemark()) return
        try { localStorage.setItem('stats.notableDay', today) } catch { /* no storage */ }
      }).catch(() => undefined)
    }
    const off = window.hub.usage.onChanged(() => { clearTimeout(timer); timer = setTimeout(check, 5000) })
    return () => { clearTimeout(timer); off() }
  }, [])

  // Report toast click: go Home and show the report.
  useEffect(
    () =>
      window.hub.report.onShow(() => {
        live.current.setActive(null)
        setPage(null)
        setHomeRequest((r) => ({ section: 'report', n: (r?.n ?? 0) + 1 }))
      }),
    []
  )

  // Phase 73: "Play" on the break countdown goes to the Games page.
  useEffect(() => {
    mascotDirector.breaks.onPlay = () => {
      live.current.setActive(null)
      setPage(null)
      setTasksOpen(false)
      setPalette(false)
      setHomeRequest((r) => ({ section: 'games', n: (r?.n ?? 0) + 1 }))
    }
    return () => {
      mascotDirector.breaks.onPlay = null
    }
  }, [])

  // A session tab, a project page or a Home request takes over from the browser tab.
  useEffect(() => {
    if (sessions.active !== null) browser.setActive(null)
  }, [sessions.active, browser.setActive]) // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    if (page || homeRequest) browser.setActive(null)
  }, [page, homeRequest]) // eslint-disable-line react-hooks/exhaustive-deps
  // Links in Claude replies can open here (optional setting, see Markdown.tsx).
  useEffect(() => {
    const onOpen = (e: Event): void => {
      const url = (e as CustomEvent<string>).detail
      if (typeof url !== 'string') return
      sessions.setActive(null)
      browser.open(url)
    }
    window.addEventListener('hub:open-browser', onOpen)
    return () => window.removeEventListener('hub:open-browser', onOpen)
  }, [sessions.setActive, browser.open]) // eslint-disable-line react-hooks/exhaustive-deps

  const setupShown = firstRun === true
  const signedIn = auth !== null && auth.mode !== null && !setupShown
  const browserShown = browser.active !== null && sessions.active === null

  // The roaming mascot notices which page is open (the kind of page only, nothing about its content).
  const pageKind = sessions.active !== null ? 'session' : browserShown ? 'browser' : page ? 'project' : 'home'
  useEffect(() => {
    if (signedIn) emitWatch({ type: 'page', page: pageKind })
  }, [pageKind, signedIn])

  // Buttons on the mascot's questions.
  const onMascotAction = useCallback(async (a: AskAction): Promise<void> => {
    if (a.id === 'dismiss') return
    const project = (await window.hub.projects.list()).find((p) => pathKey(p.path) === pathKey(a.projectPath))
    if (a.id === 'start-session') {
      setPage(null)
      await onQuickPrompt(a.projectPath, a.text)
      return
    }
    if (!project) return
    live.current.setActive(null)
    setPage(project)
    roamGoTo(a.panel)
  }, [onQuickPrompt])

  return (
    <div className={`hud${booting ? ' booting' : ''}`}>
      <div className="hud-grid" aria-hidden />
      {booting && <BootSequence onDone={() => { bootPlayed = true; setBooting(false) }} />}
      {glitch > 0 && motion === 'full' && <div key={glitch} className="alert-glitch" aria-hidden data-testid="alert-glitch" />}
      <TitleBar tasksOpen={tasksOpen} onToggleTasks={signedIn ? () => setTasksOpen((o) => !o) : undefined} />
      {signedIn && <Tabs s={sessions} b={browser} onHome={() => setPage(null)} onNew={newSession} />}
      <main className={`hud-body${sessions.active || browserShown ? ' chat-body' : ''}`}>
        {auth === null || firstRun === null ? null : setupShown ? (
          <FirstRun auth={auth} onAuth={setAuth} onDone={finishFirstRun} />
        ) : auth.mode === null ? (
          <AuthSetup state={auth} onDone={setAuth} />
        ) : (
          <>
            {/* Chats stay mounted so a hidden tab keeps its transcript and scroll. */}
            {sessions.tabs.map((t) => (
              <Chat
                key={t.tabId}
                tab={t}
                sessions={sessions}
                tabId={t.tabId}
                chat={sessions.chats[t.tabId] ?? emptyChat()}
                visible={sessions.active === t.tabId}
                initialDraft={t.draft}
              />
            ))}
            {/* Browser tabs stay mounted so a hidden tab keeps its page; only the active one is drawn. */}
            {browser.tabs.map((t) => (
              <div key={t.id} style={{ display: browserShown && browser.active === t.id ? 'flex' : 'none', flex: 1, minHeight: 0 }}>
                <BrowserTab id={t.id} initialUrl={t.url} visible={browserShown && browser.active === t.id && !palette && !tasksOpen} />
              </div>
            ))}
            {sessions.active === null && !browserShown && page && (
              <ProjectPage project={page} onBack={() => setPage(null)} onOpenSession={sessions.open}
                onOpenUsage={() => {
                  setPage(null)
                  setHomeRequest((r) => ({ section: 'usage', n: (r?.n ?? 0) + 1 }))
                }}
              />
            )}
            {sessions.active === null && !browserShown && !page && (
              <HudHome
                auth={auth}
                theme={theme}
                onTheme={changeTheme}
                onResetAuth={() => void window.hub.auth.reset().then(setAuth)}
                onRunSetup={() => {
                  void window.hub.firstRun.setDone(false)
                  setFirstRun(true)
                }}
                onOpenSession={sessions.open}
                onOpenPage={setPage}
                onOpenTask={(t) => void openTask(t)}
                request={homeRequest}
              />
            )}
          </>
        )}
      </main>
      {tasksOpen && signedIn && (
        <TasksDrawer
          onClose={() => setTasksOpen(false)}
          onOpenTask={(t) => {
            setTasksOpen(false)
            void openTask(t)
          }}
        />
      )}
      {palette && signedIn && (
        <CommandPalette
          onClose={() => setPalette(false)}
          onHome={() => {
            sessions.setActive(null)
            browser.setActive(null)
            setPage(null)
          }}
          onPage={(p) => {
            sessions.setActive(null)
            setPage(p)
          }}
          onSession={sessions.open}
          activeProject={sessions.tabs.find((t) => t.tabId === sessions.active) ?? null}
          onSwitcher={() => window.dispatchEvent(new Event(TOGGLE_SWITCHER_EVENT))}
          onTerminal={() => window.dispatchEvent(new Event(TOGGLE_TERMINAL_EVENT))}
          onBrowser={() => {
            sessions.setActive(null)
            browser.open()
          }}
          onTheme={changeTheme}
          onScriptStarted={(p) => {
            sessions.setActive(null)
            setPage(p)
          }}
        />
      )}
      {picker && signedIn && (
        <ProjectPicker
          title="New session in which project?"
          onClose={() => setPicker(false)}
          onPick={(p) => {
            setPicker(false)
            setPage(null)
            void sessions.open(p).catch(() => undefined)
          }}
        />
      )}
      <HudBreakCard />
      {signedIn && <RoamLayer onAction={(a) => void onMascotAction(a)} />}
    </div>
  )
}
