/** Phase 67: every card of the Mascot page by id. The layouts only decide where each card goes. */
import { SectionCard } from '../../ui/controls'
import type { AnimationTest } from '../useAnimationTest'
import { BondCard } from './bondCard'
import { CompanionCard, PetWindowCard } from './desktopCards'
import { LookCard, MovementCard, SizeCard } from './lookCards'
import { PacksCard } from './packsCard'
import { ClaudeReactions, YouReactions } from './reactionCards'
import { BreakCardSettings, SpeechCard } from './speechCards'
import { TestAnimationsCard, TestEventsCard } from './testCards'

const CARDS = {
  bond: ['Bond', () => <BondCard />],
  claude: ['Claude and events', () => <ClaudeReactions />],
  you: ['You', () => <YouReactions />],
  look: ['Appearance', () => <LookCard />],
  size: ['Size', () => <SizeCard />],
  packs: ['Character packs', () => <PacksCard />],
  movement: ['Movement', () => <MovementCard />],
  pet: ['Desktop pet window', () => <PetWindowCard />],
  companion: ['On the desktop', () => <CompanionCard />],
  speech: ['Speech', () => <SpeechCard />],
  breaks: ['Breaks', () => <BreakCardSettings />],
  anims: ['Test animations', (test: AnimationTest) => <TestAnimationsCard test={test} />],
  events: ['Test mood and events', () => <TestEventsCard />]
} satisfies Record<string, [string, (test: AnimationTest) => React.JSX.Element]>

export type CardId = keyof typeof CARDS

export function Card({ id, test, className }: { id: CardId; test: AnimationTest; className?: string }): React.JSX.Element {
  const [title, body] = CARDS[id]
  return (
    <SectionCard title={title} className={className}>
      {body(test)}
    </SectionCard>
  )
}
