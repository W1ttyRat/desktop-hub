/** Phase 72: the bond meter of each character; the chosen one is marked. */
import { useSyncExternalStore } from 'react'
import { BOND_MAX, BOND_NAMES, BOND_THRESHOLDS, bondLevel } from '@shared/mascot/bond'
import { bondVersion, pointsOf, subscribeBond } from '../bondStore'
import { getCharacter, subscribeCharacter } from '../characters'
import { characterLabel, usePacks } from '../packs'
import { MASCOT_CHARACTERS } from '../pictureLayout'

export function BondCard(): React.JSX.Element {
  useSyncExternalStore(subscribeBond, bondVersion)
  const chosen = useSyncExternalStore(subscribeCharacter, getCharacter)
  const packs = usePacks()
  return (
    <div data-testid="bond-card">
      {[...MASCOT_CHARACTERS, ...packs.map((p) => p.id)].map((c) => {
        const points = Math.floor(pointsOf(c))
        const level = bondLevel(points)
        const next = BOND_THRESHOLDS[level + 1]
        return (
          <div key={c} className={`mp-bond${c === chosen ? ' on' : ''}`} data-testid={`bond-${c}`}>
            <span>
              <b>{characterLabel(c)}</b> {BOND_NAMES[level]}
            </span>
            <small className="ui-sub">{next ? `${points} / ${next}` : points}</small>
            <meter min={0} max={BOND_MAX} value={points} aria-label={`${characterLabel(c)} bond`} />
          </div>
        )
      })}
      <p className="ui-sub">
        Grows with time together, finished sessions and head pats (hold the mouse button and stroke its head). Fades slowly
        after a day apart. A closer bond brings more reactions and lines.
      </p>
    </div>
  )
}
