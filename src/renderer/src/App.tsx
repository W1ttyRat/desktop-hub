import { useEffect, useState } from 'react'
import type { AuthState, ThemeId } from '@shared/ipc'
import { applyTheme } from './theme/themes'
import { TitleBar } from './hud/TitleBar'
import { AuthSetup } from './hud/AuthSetup'
import { HudHome } from './hud/HudHome'

export function App(): React.JSX.Element {
  const [theme, setTheme] = useState<ThemeId | null>(null)
  const [auth, setAuth] = useState<AuthState | null>(null)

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

  return (
    <div className="hud">
      <div className="hud-grid" aria-hidden />
      <TitleBar theme={theme} onTheme={changeTheme} />
      <main className="hud-body">
        {auth === null ? null : auth.mode === null ? (
          <AuthSetup state={auth} onDone={setAuth} />
        ) : (
          <HudHome auth={auth} onResetAuth={() => void window.hub.auth.reset().then(setAuth)} />
        )}
      </main>
    </div>
  )
}
