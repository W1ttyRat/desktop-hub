import { useEffect, useState } from 'react'
import { PanelIntro } from '../common/Feat'
import { EVENT_KINDS, type PhoneEventKind, type PhoneSettings, type PhoneState } from '@shared/notifications/phone'
import { Field, TimeRangeField, Toggle } from '../../ui/controls'

const LABELS: Record<PhoneEventKind, string> = {
  permission: 'A session needs permission',
  finished: 'A session or script finished',
  failed: 'A session or script failed',
  briefing: 'Morning briefing is ready',
  report: '"Needs your attention" report is ready'
}

/** Optional push to your phone through ntfy. The topic is write-only: it is stored encrypted and never shown again. */
export function PhoneSettingsPanel(): React.JSX.Element {
  const [st, setSt] = useState<PhoneState | null>(null)
  const [topic, setTopic] = useState('')
  const [err, setErr] = useState('')
  const [busy, setBusy] = useState(false)
  useEffect(() => {
    void window.hub.phone.get().then(setSt)
    return window.hub.phone.onState(setSt)
  }, [])
  if (!st) return <p className="dim">Loading…</p>
  const s = st.settings

  const save = (next: PhoneSettings): void => {
    setSt({ ...st, settings: next })
    void window.hub.phone.set(next).then(setSt)
  }
  const saveTopic = (t: string | null): void => {
    setErr('')
    window.hub.phone.setTopic(t).then(
      (n) => {
        setSt(n)
        setTopic('')
      },
      (e: unknown) => setErr(e instanceof Error ? e.message.replace(/^Error invoking remote method '[^']*': (Error: )?/, '') : 'Could not save')
    )
  }
  const test = (): void => {
    setBusy(true)
    void window.hub.phone
      .test()
      .then(setSt)
      .finally(() => setBusy(false))
  }
  const off = !s.enabled

  return (
    <div data-testid="phone-settings">
      <PanelIntro>
        Sends a short message to your phone when you are away. Install the free ntfy app and subscribe to a hard-to-guess topic name; paste the same
        name here. Anyone who knows the topic can read the messages, so make it long.
      </PanelIntro>
      <Toggle label="Send alerts to my phone" checked={s.enabled} onChange={(enabled) => save({ ...s, enabled })} />
      <div className="row">
        <input
          type="password"
          className="ui-input"
          autoComplete="off"
          aria-label="ntfy topic"
          placeholder={st.hasTopic ? 'Topic saved (hidden). Paste a new one to replace it' : 'Topic, e.g. hub-7f3k9x2m4q'}
          value={topic}
          onChange={(e) => setTopic(e.target.value)}
        />
        <button className="btn" disabled={!topic.trim()} onClick={() => saveTopic(topic.trim())}>Save topic</button>
        {st.hasTopic && <button className="btn" onClick={() => saveTopic(null)}>Remove</button>}
      </div>
      {err && <p className="warn">{err}</p>}
      <div className="row">
        <button className="btn" disabled={!st.hasTopic || busy} onClick={test}>{busy ? 'Sending…' : 'Send test'}</button>
        <span className="dim">
          {st.last ? (st.last.ok ? `Last send OK (${new Date(st.last.at).toLocaleTimeString()})` : `Last send failed: ${st.last.error ?? 'unknown'}`) : 'Nothing sent yet'}
        </span>
      </div>
      {EVENT_KINDS.map((k) => (
        <Toggle key={k} label={LABELS[k]} disabled={off} checked={s.events[k]} onChange={(v) => save({ ...s, events: { ...s.events, [k]: v } })} />
      ))}
      <Toggle label="Hide project names in messages" disabled={off} checked={s.hideNames} onChange={(hideNames) => save({ ...s, hideNames })} />
      <Toggle
        label="Only when the HUD is not focused or the PC is idle"
        disabled={off}
        checked={s.onlyWhenAway}
        onChange={(onlyWhenAway) => save({ ...s, onlyWhenAway })}
      />
      <Toggle
        label="Quiet hours (no phone messages)"
        disabled={off}
        checked={s.quiet.enabled}
        onChange={(enabled) => save({ ...s, quiet: { ...s.quiet, enabled } })}
      />
      <TimeRangeField
        label="Quiet time"
        name="Phone quiet"
        disabled={off || !s.quiet.enabled}
        from={s.quiet.from}
        to={s.quiet.to}
        onSave={(r) => save({ ...s, quiet: { ...s.quiet, ...r } })}
      />
      <Field label="Minimum seconds between messages" htmlFor="phone-gap">
        <input
          id="phone-gap"
          type="number"
          className="ui-input ui-number"
          min={0}
          max={3600}
          disabled={off}
          value={s.minGapSec}
          onChange={(e) => save({ ...s, minGapSec: Number(e.target.value) || 0 })}
        />
      </Field>
      <p className="dim">Messages are short text only: project name and what happened (no file contents, paths or keys). Permission requests ignore the minimum gap.</p>
    </div>
  )
}
