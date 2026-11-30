/** Phase 67, design B "Bento wall": a large preview on top and every card on one grid. */
import { useSyncExternalStore } from 'react'
import { SectionCard } from '../../ui/controls'
import { getCharacter, subscribeCharacter } from '../characters'
import { useMascotInputs } from '../MascotController'
import { useCharacterLabel } from '../packs'
import type { AnimationTest } from '../useAnimationTest'
import { Card, type CardId } from './cards'
import { CharacterPicker, Stage } from './parts'

/** Grid width of each card, in reading order. */
const GRID: [CardId, 'third' | 'half' | 'full'][] = [
  ['look', 'third'],
  ['size', 'third'],
  ['movement', 'third'],
  ['bond', 'full'],
  ['packs', 'full'],
  ['claude', 'half'],
  ['you', 'half'],
  ['pet', 'third'],
  ['companion', 'third'],
  ['speech', 'third'],
  ['breaks', 'third'],
  ['anims', 'third'],
  ['events', 'third']
]

export function LayoutBento({ test }: { test: AnimationTest }): React.JSX.Element {
  const character = useSyncExternalStore(subscribeCharacter, getCharacter)
  const label = useCharacterLabel(character)
  const m = useMascotInputs()
  return (
    <div className="mp-bento-wrap">
      <SectionCard>
        <div className="mp-hero">
          <Stage test={test} />
          <div className="mp-hero-info">
            <h2>{label}</h2>
            <p className="ui-sub">
              {m.state}, feeling {m.emotion}
            </p>
            <CharacterPicker />
          </div>
        </div>
      </SectionCard>
      <div className="mp-bento">
        {GRID.map(([id, width]) => (
          <Card key={id} id={id} test={test} className={`mp-${width}`} />
        ))}
      </div>
    </div>
  )
}
