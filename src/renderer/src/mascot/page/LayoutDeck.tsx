/** Phase 67, design A "Command deck": the preview stays at the left, cards are grouped in tabs. */
import { useState, useSyncExternalStore } from 'react'
import { SectionCard } from '../../ui/controls'
import { getCharacter, subscribeCharacter } from '../characters'
import { useCharacterLabel } from '../packs'
import type { AnimationTest } from '../useAnimationTest'
import { Card, type CardId } from './cards'
import { CharacterPicker, Stage } from './parts'

const TABS: { id: string; label: string; cards: CardId[] }[] = [
  { id: 'behaviour', label: 'Behaviour', cards: ['bond', 'claude', 'you'] },
  { id: 'look', label: 'Look', cards: ['look', 'size', 'packs'] },
  { id: 'desktop', label: 'Desktop', cards: ['movement', 'pet', 'companion'] },
  { id: 'speech', label: 'Speech and breaks', cards: ['speech', 'breaks'] },
  { id: 'lab', label: 'Test lab', cards: ['anims', 'events'] }
]

export function LayoutDeck({ test }: { test: AnimationTest }): React.JSX.Element {
  const [tab, setTab] = useState('behaviour')
  const character = useSyncExternalStore(subscribeCharacter, getCharacter)
  const label = useCharacterLabel(character)
  const current = TABS.find((t) => t.id === tab) ?? TABS[0]
  return (
    <div className="mp-deck">
      <aside>
        <SectionCard title={label}>
          <Stage test={test} />
          <CharacterPicker />
        </SectionCard>
      </aside>
      <div className="mp-deck-main">
        <div className="mp-tabs" role="tablist">
          {TABS.map((t) => (
            <button key={t.id} type="button" role="tab" data-testid={`mascot-tab-${t.id}`} aria-selected={t.id === current.id} onClick={() => setTab(t.id)}>
              {t.label}
            </button>
          ))}
        </div>
        <div className="mp-cols" role="tabpanel">
          {current.cards.map((id) => (
            <Card key={id} id={id} test={test} />
          ))}
        </div>
      </div>
    </div>
  )
}
