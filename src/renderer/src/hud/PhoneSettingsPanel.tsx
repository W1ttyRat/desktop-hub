import { useEffect, useState } from 'react'
import { PanelIntro } from './Feat'
import { EVENT_KINDS, type PhoneEventKind, type PhoneSettings, type PhoneState } from '@shared/phone'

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
      <label className="row check">
        <input type="checkbox" checked={s.enabled} onChange={(e) => save({ ...s, enabled: e.target.checked })} />
        Send alerts to my phone
      </label>
      <div className="row">
        <input
          type="password"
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
        <label className="row check" key={k}>
          <input
            type="checkbox"
            disabled={off}
            checked={s.events[k]}
            onChange={(e) => save({ ...s, events: { ...s.events, [k]: e.target.checked } })}
          />
          {LABELS[k]}
        </label>
      ))}
      <label className="row check">
        <input type="checkbox" disabled={off} checked={s.hideNames} onChange={(e) => save({ ...s, hideNames: e.target.checked })} />
        Hide project names in messages
      </label>
      <label className="row check">
        <input type="checkbox" disabled={off} checked={s.onlyWhenAway} onChange={(e) => save({ ...s, onlyWhenAway: e.target.checked })} />
        Only when the HUD is not focused or the PC is idle
      </label>
      <label className="row check">
        <input
          type="checkbox"
          disabled={off}
          checked={s.quiet.enabled}
          onChange={(e) => save({ ...s, quiet: { ...s.quiet, enabled: e.target.checked } })}
        />
        Quiet hours (no phone messages)
      </label>
      <div className="row">
        <input
          type="time"
          aria-label="Phone quiet from"
          disabled={off || !s.quiet.enabled}
          value={s.quiet.from}
          onChange={(e) => e.target.value && save({ ...s, quiet: { ...s.quiet, from: e.target.value } })}
        />
        <span className="dim">to</span>
        <input
          type="time"
          aria-label="Phone quiet to"
          disabled={off || !s.quiet.enabled}
          value={s.quiet.to}
          onChange={(e) => e.target.value && save({ ...s, quiet: { ...s.quiet, to: e.target.value } })}
        />
      </div>
      <label className="row">
        <span className="dim">Minimum seconds between messages</span>
        <input
          type="number"
          min={0}
          max={3600}
          disabled={off}
          value={s.minGapSec}
          onChange={(e) => save({ ...s, minGapSec: Number(e.target.value) || 0 })}
        />
      </label>
      <p className="dim">Messages are short text only: project name and what happened (no file contents, paths or keys). Permission requests ignore the minimum gap.</p>
    </div>
  )
}
