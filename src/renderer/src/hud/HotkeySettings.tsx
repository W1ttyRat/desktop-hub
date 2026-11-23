import { Feat } from './Feat'
import { useEffect, useState } from 'react'
import { acceleratorFromEvent, type HotkeyState } from '@shared/hotkey'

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
      <label className="row check">
        <input type="checkbox" checked={state.enabled} onChange={(e) => apply({ enabled: e.target.checked, accelerator: state.accelerator })} />
        <Feat id="quick-prompt">Global hotkey opens the quick prompt from any app</Feat>
      </label>
      <div className="row">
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
      </div>
      {state.error && <p className="error">{state.error}</p>}
    </div>
  )
}
