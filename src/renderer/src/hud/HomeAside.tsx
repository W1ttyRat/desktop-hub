import { useEffect, useState, useSyncExternalStore } from 'react'
import { getHologram, subscribeHologram } from '../mascot/holoSetting'
import type { Report, ReportTarget } from '@shared/report'

import { Frame } from './Frame'
import { Mascot } from '../mascot/Mascot'
import { SpeechBubble } from '../mascot/SpeechBubble'
import { mascotDirector } from '../mascot/director'
import { attentionItems } from './homeBrief'


/** The mascot on its ring motif with a speech line and actions. */
export function MascotPanel({ onShowReport }: { onShowReport: () => void }): React.JSX.Element {
  const holo = useSyncExternalStore(subscribeHologram, getHologram)
  return (
    <Frame className="aside-mascot" flip>
      <div className="aside-stage">
        {holo && <span className="ring-motif" aria-hidden />}
        <Mascot />
      </div>
      <SpeechBubble />
      <div className="row aside-actions">
        <button className="btn small" onClick={() => mascotDirector.praise()}>Praise</button>
        <button className="btn small" onClick={onShowReport}>Open report</button>
      </div>
    </Frame>
  )
}

/** "Needs your attention": the most urgent items of the last daily report. */
export function AttentionPanel({ onJump }: { onJump: (t: ReportTarget) => void }): React.JSX.Element {
  const [last, setLast] = useState<Report | null>(null)
  useEffect(() => {
    void window.hub.report.get().then((s) => setLast(s.last))
    return window.hub.report.onState((s) => setLast(s.last))
  }, [])
  const items = attentionItems(last)
  return (
    <Frame className="aside-attention">
      <h2 className="panel-title">Needs your attention</h2>
      {items.length === 0 ? (
        <p className="dim" data-testid="attention-empty">{last ? 'Nothing is waiting for you.' : 'No report yet. Open the report to run one.'}</p>
      ) : (
        <ul className="attention-list" data-testid="attention-list">
          {items.map((i) => (
            <li key={i.id}>
              <button className="report-link" onClick={() => onJump(i.target)}>{i.text}</button>
              {i.detail && <span className="dim"> {i.detail}</span>}
            </li>
          ))}
        </ul>
      )}
    </Frame>
  )
}
