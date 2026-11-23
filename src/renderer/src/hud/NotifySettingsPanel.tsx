import { useEffect, useState } from 'react'
import { PanelIntro } from './Feat'
import type { NotifySettings } from '@shared/tasks'

/** Which task events show a Windows toast, plus quiet hours. Saved in main as soon as it changes. */
export function NotifySettingsPanel(): React.JSX.Element {
  const [s, setS] = useState<NotifySettings | null>(null)
  useEffect(() => {
    void window.hub.tasks.getSettings().then(setS)
  }, [])
  if (!s) return <p className="dim">Loading…</p>

  const save = (next: NotifySettings): void => {
    setS(next)
    void window.hub.tasks.setSettings(next).then(setS)
  }
  const box = (label: string, key: 'enabled' | 'permission' | 'finished' | 'failed', off = false): React.JSX.Element => (
    <label className="row check">
      <input type="checkbox" disabled={off} checked={s[key]} onChange={(e) => save({ ...s, [key]: e.target.checked })} />
      {label}
    </label>
  )

  return (
    <div data-testid="notify-settings">
      <PanelIntro>Windows pop-ups for things that happen while you are in another window: a session needs your answer, or a task ends.</PanelIntro>
      {box('Show Windows toasts for background tasks', 'enabled')}
      {box('A session needs permission', 'permission', !s.enabled)}
      {box('A session or script finished', 'finished', !s.enabled)}
      {box('A session or script failed', 'failed', !s.enabled)}
      <label className="row check">
        <input
          type="checkbox"
          disabled={!s.enabled}
          checked={s.quiet.enabled}
          onChange={(e) => save({ ...s, quiet: { ...s.quiet, enabled: e.target.checked } })}
        />
        Quiet hours (no toasts)
      </label>
      <div className="row">
        <input
          type="time"
          aria-label="Quiet from"
          disabled={!s.enabled || !s.quiet.enabled}
          value={s.quiet.from}
          onChange={(e) => e.target.value && save({ ...s, quiet: { ...s.quiet, from: e.target.value } })}
        />
        <span className="dim">to</span>
        <input
          type="time"
          aria-label="Quiet to"
          disabled={!s.enabled || !s.quiet.enabled}
          value={s.quiet.to}
          onChange={(e) => e.target.value && save({ ...s, quiet: { ...s.quiet, to: e.target.value } })}
        />
      </div>
      <p className="dim">The tray icon and the Tasks list keep updating during quiet hours. Toasts are skipped while the HUD is focused.</p>
    </div>
  )
}
