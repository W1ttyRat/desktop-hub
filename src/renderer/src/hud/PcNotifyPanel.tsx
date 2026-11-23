import { useEffect, useState } from 'react'
import { PanelIntro } from './Feat'
import type { PcNotifySettings, PcNotifyState, PcNotifyStatus } from '@shared/pcnotify'

const STATUS: Record<PcNotifyStatus, string> = {
  off: 'Off',
  starting: 'Starting…',
  listening: 'Listening',
  denied: 'Windows denied access: Settings → Privacy & security → Notifications → allow notification access',
  unavailable: 'Not available on this PC'
}

/** The mascot reacts to new Windows notifications. Only the sending app is looked at; no text is read or stored. */
export function PcNotifyPanel(): React.JSX.Element {
  const [s, setS] = useState<PcNotifyState | null>(null)
  useEffect(() => {
    void window.hub.pcNotify.get().then(setS)
    return window.hub.pcNotify.onState(setS)
  }, [])
  if (!s) return <p className="dim">Loading…</p>

  const save = (settings: PcNotifySettings): void => {
    setS({ ...s, settings })
    void window.hub.pcNotify.set(settings).then(setS)
  }
  const box = (label: string, key: keyof PcNotifySettings, off = false): React.JSX.Element => (
    <label className="row check">
      <input type="checkbox" disabled={off} checked={s.settings[key]} onChange={(e) => save({ ...s.settings, [key]: e.target.checked })} />
      {label}
    </label>
  )

  return (
    <div data-testid="pcnotify-settings">
      <PanelIntro>Lets the mascot notice new Windows notifications (like Outlook mail) and react. It does not read their text.</PanelIntro>
      {box('Mascot reacts to new PC notifications', 'enabled')}
      {box('New Outlook mail', 'outlook', !s.settings.enabled)}
      {box('Other apps', 'other', !s.settings.enabled)}
      <p className="dim" data-testid="pcnotify-status">
        {STATUS[s.status]} · reads only which app notified, never the text
      </p>
    </div>
  )
}
