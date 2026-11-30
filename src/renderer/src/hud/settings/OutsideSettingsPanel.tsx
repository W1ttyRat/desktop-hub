// Settings for Claude sessions outside the hub: log watching and the optional permission hook.
import { useEffect, useState } from 'react'
import type { OutsideSettings, OutsideState } from '@shared/notifications/outside'
import { Toggle } from '../../ui/controls'
import { PanelIntro } from '../common/Feat'

export function OutsideSettingsPanel(): React.JSX.Element {
  const [s, setS] = useState<OutsideState | null>(null)
  useEffect(() => {
    void window.hub.outside.get().then(setS)
  }, [])
  if (!s) return <p className="dim">Loading…</p>

  const save = (patch: Partial<OutsideSettings>): void => {
    void window.hub.outside.set({ watch: s.watch, hooks: s.hooks, ...patch }).then(setS)
  }

  return (
    <div data-testid="outside-settings">
      <PanelIntro>
        Claude sessions you run in a terminal or another app also move the mascot and show in Tasks, marked as outside
        sessions. They never send toasts or phone alerts.
      </PanelIntro>
      <Toggle
        label="React to outside sessions (reads their logs only)"
        testId="outside-watch"
        checked={s.watch}
        onChange={(watch) => save({ watch })}
      />
      <Toggle
        label="Show when they wait for permission (adds a hook)"
        testId="outside-hooks"
        checked={s.hooks}
        disabled={!s.watch}
        onChange={(hooks) => save({ hooks })}
      />
      <p className="dim">
        The hook goes into {s.settingsPath}. The file is backed up next to it first, and switching this off removes only
        the hub's own entry. It needs the log setting above, which shows the hub that a request was answered, so switching
        that off removes the hook too. Sessions that are already running may need a restart to pick it up.
      </p>
      {s.error && <p className="error">{s.error}</p>}
    </div>
  )
}
