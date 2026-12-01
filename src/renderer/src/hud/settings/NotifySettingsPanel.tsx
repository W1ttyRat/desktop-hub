import { useEffect, useState } from 'react'
import { PanelIntro } from '../common/Feat'
import type { NotifySettings } from '@shared/notifications/tasks'
import { TimeRangeField, Toggle } from '../../ui/controls'

/** Which task events show a Windows toast, quiet hours and taskbar flashing. Saved in main as soon as it changes. */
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
  const box = (label: string, key: 'enabled' | 'permission' | 'finished' | 'failed' | 'flash', off = false): React.JSX.Element => (
    <Toggle label={label} disabled={off} checked={s[key]} onChange={(v) => save({ ...s, [key]: v })} />
  )

  return (
    <div data-testid="notify-settings">
      <PanelIntro>Windows pop-ups for things that happen while you are in another window: a session needs your answer, or a task ends.</PanelIntro>
      {box('Show Windows toasts for background tasks', 'enabled')}
      {box('A session needs permission', 'permission', !s.enabled)}
      {box('A session or script finished', 'finished', !s.enabled)}
      {box('A session or script failed', 'failed', !s.enabled)}
      <Toggle
        label="Quiet hours (no toasts)"
        disabled={!s.enabled}
        checked={s.quiet.enabled}
        onChange={(enabled) => save({ ...s, quiet: { ...s.quiet, enabled } })}
      />
      <TimeRangeField
        label="Quiet time"
        name="Quiet"
        disabled={!s.enabled || !s.quiet.enabled}
        from={s.quiet.from}
        to={s.quiet.to}
        onSave={(r) => save({ ...s, quiet: { ...s.quiet, ...r } })}
      />
      {box('Flash the taskbar button when a session needs permission or ends', 'flash')}
      <p className="dim">Flashing stops when you focus the HUD and ignores quiet hours.</p>
      <p className="dim">The tray icon and the Tasks list keep updating during quiet hours. Toasts are skipped while the HUD is focused.</p>
    </div>
  )
}
