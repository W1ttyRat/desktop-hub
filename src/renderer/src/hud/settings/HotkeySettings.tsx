import { Feat } from '../common/Feat'
import { useEffect, useState } from 'react'
import { acceleratorFromEvent, type HotkeyState } from '@shared/ui/hotkey'
import { Field, Toggle } from '../../ui/controls'

/** Settings for the global quick-prompt hotkey: capture a combination, enable/disable, see conflicts. */
export function HotkeySettings(): React.JSX.Element {
  const [state, setState] = useState<HotkeyState | null>(null)
  const [capturing, setCapturing] = useState(false)

  useEffect(() => {
    void window.hub.quick.getHotkey().then(setState)
  }, [])

  if (!state) return <p className="dim">Loading…</p>

  const apply = (next: { enabled: boolean; accelerator: string }): void =>
    void window.hub.quick.setHotkey(next).then(setState)

  return (
    <div data-testid="hotkey-settings">
      <Toggle
        label={<Feat id="quick-prompt">Global hotkey opens the quick prompt from any app</Feat>}
        checked={state.enabled}
        onChange={(enabled) => apply({ enabled, accelerator: state.accelerator })}
      />
      <Field label="Key combination">
        <span className="ui-range">
        <button
          className={`btn small${capturing ? ' primary' : ''}`}
          disabled={!state.enabled}
          onClick={() => setCapturing(true)}
          onBlur={() => setCapturing(false)}
          onKeyDown={(e) => {
            if (!capturing) return
            e.preventDefault()
            if (e.key === 'Escape') return setCapturing(false)
            const acc = acceleratorFromEvent(e)
            if (acc) {
              setCapturing(false)
              apply({ enabled: true, accelerator: acc })
            }
          }}
        >
          {capturing ? 'Press the new combination… (Esc cancels)' : state.accelerator}
        </button>
        {state.enabled && state.registered && <span className="ok">active</span>}
        </span>
      </Field>
      {state.error && <p className="error">{state.error}</p>}
    </div>
  )
}
