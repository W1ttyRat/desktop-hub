import { useEffect, useState, useSyncExternalStore } from 'react'
import { getHologram, subscribeHologram } from '../mascot/holoSetting'
import type { Report, ReportTarget } from '@shared/report'

import { Frame } from './Frame'
import { Mascot } from '../mascot/Mascot'
import { SpeechBubble } from '../mascot/SpeechBubble'
import { mascotDirector } from '../mascot/director'
import { attentionItems } from './homeBrief'


/** Home right column: the mascot on its ring motif with a speech line and actions, then the "Needs your attention" list from the daily report. */
export function HomeAside({ onJump, onShowReport }: { onJump: (t: ReportTarget) => void; onShowReport: () => void }): React.JSX.Element {
  const [last, setLast] = useState<Report | null>(null)
  useEffect(() => {
    void window.hub.report.get().then((s) => setLast(s.last))
    return window.hub.report.onState((s) => setLast(s.last))
  }, [])
  const holo = useSyncExternalStore(subscribeHologram, getHologram)
  const items = attentionItems(last)
  return (
    <aside className="home-aside" aria-label="Mascot and attention">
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
    </aside>
  )
}
