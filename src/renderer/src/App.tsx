import { useEffect, useState } from 'react'
import type { AuthState, ThemeId } from '@shared/ipc'
import { applyTheme } from './theme/themes'
import { TitleBar } from './hud/TitleBar'
import { AuthSetup } from './hud/AuthSetup'
import { HudHome } from './hud/HudHome'
import { Tabs } from './hud/Tabs'
import { Chat } from './hud/Chat'
import { emptyChat } from './hud/chatState'
import { useSessions } from './hud/useSessions'
import { useMascotHost } from './mascot/useMascotHost'

export function App(): React.JSX.Element {
  const [theme, setTheme] = useState<ThemeId | null>(null)
  const [auth, setAuth] = useState<AuthState | null>(null)
  const sessions = useSessions()
  useMascotHost()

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

  const signedIn = auth !== null && auth.mode !== null

  return (
    <div className="hud">
      <div className="hud-grid" aria-hidden />
      <TitleBar theme={theme} onTheme={changeTheme} />
      {signedIn && <Tabs s={sessions} />}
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
            {sessions.active === null && (
              <HudHome
                auth={auth}
                onResetAuth={() => void window.hub.auth.reset().then(setAuth)}
                onOpenSession={sessions.open}
              />
            )}
          </>
        )}
      </main>
    </div>
  )
}
