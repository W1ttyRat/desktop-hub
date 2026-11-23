import { useCallback, useEffect, useRef, useState } from 'react'
import type { AuthState, Project, ThemeId } from '@shared/ipc'
import { applyTheme } from './theme/themes'
import { TitleBar } from './hud/TitleBar'
import { AuthSetup } from './hud/AuthSetup'
import { HudHome } from './hud/HudHome'
import { Tabs } from './hud/Tabs'
import { ProjectPage } from './hud/ProjectPage'
import { Chat } from './hud/Chat'
import { emptyChat } from './hud/chatState'
import { useSessions } from './hud/useSessions'
import { useMascotHost } from './mascot/useMascotHost'
import { useVoiceReplies } from './hud/useVoiceReplies'
import { CommandPalette } from './hud/CommandPalette'

export function App(): React.JSX.Element {
  const [theme, setTheme] = useState<ThemeId | null>(null)
  const [auth, setAuth] = useState<AuthState | null>(null)
  const [page, setPage] = useState<Project | null>(null)
  const [palette, setPalette] = useState(false)
  const sessions = useSessions()
  useMascotHost()
  useVoiceReplies(sessions.active)

  useEffect(() => {
    void window.hub.theme.get().then((t) => {
      applyTheme(t)
      setTheme(t)
    })
    void window.hub.auth.getState().then(setAuth)
  }, [])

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

  // Prompt from the global quick window: continue the open tab for that project, else start a session.
  const live = useRef(sessions)
  live.current = sessions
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

  const signedIn = auth !== null && auth.mode !== null

  return (
    <div className="hud">
      <div className="hud-grid" aria-hidden />
      <TitleBar theme={theme} onTheme={changeTheme} />
      {signedIn && <Tabs s={sessions} onHome={() => setPage(null)} />}
      <main className={`hud-body${sessions.active ? ' chat-body' : ''}`}>
        {auth === null ? null : auth.mode === null ? (
          <AuthSetup state={auth} onDone={setAuth} />
        ) : (
          <>
            {/* Chats stay mounted so a hidden tab keeps its transcript and scroll. */}
            {sessions.tabs.map((t) => (
              <Chat
                key={t.tabId}
                tabId={t.tabId}
                chat={sessions.chats[t.tabId] ?? emptyChat()}
                visible={sessions.active === t.tabId}
              />
            ))}
            {sessions.active === null && page && (
              <ProjectPage project={page} onBack={() => setPage(null)} onOpenSession={sessions.open} />
            )}
            {sessions.active === null && !page && (
              <HudHome
                auth={auth}
                onResetAuth={() => void window.hub.auth.reset().then(setAuth)}
                onOpenSession={sessions.open}
                onOpenPage={setPage}
              />
            )}
          </>
        )}
      </main>
      {palette && signedIn && (
        <CommandPalette
          onClose={() => setPalette(false)}
          onHome={() => {
            sessions.setActive(null)
            setPage(null)
          }}
          onPage={(p) => {
            sessions.setActive(null)
            setPage(p)
          }}
          onSession={sessions.open}
          onTheme={changeTheme}
          onScriptStarted={(p) => {
            sessions.setActive(null)
            setPage(p)
          }}
        />
      )}
    </div>
  )
}
