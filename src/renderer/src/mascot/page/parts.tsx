/** Phase 67: pieces shared by the layouts: the character picker and the live preview stage. */
import { useSyncExternalStore } from 'react'
import bakedJson from '../../../../../resources/mascot/baked.json'
import shardArt from '../../../../../resources/mascot/illustrated/idle.png'
import voltArt from '../../../../../resources/mascot/illustrated-volt/idle.png'
import nyxArt from '../../../../../resources/mascot/illustrated-nyx/idle.png'
import { getCharacter, setCharacter, subscribeCharacter } from '../characters'
import { Mascot } from '../Mascot'
import { usePacks } from '../packs'
import { CHARACTER_LABELS, MASCOT_CHARACTERS, type BuiltinCharacter } from '../pictureLayout'
import { SpeechBubble } from '../SpeechBubble'
import type { AnimationTest } from '../useAnimationTest'

const ART: Record<BuiltinCharacter, string> = { shard: shardArt, volt: voltArt, nyx: nyxArt }
/** Frames in each idle strip; the picker shows the first one. */
const FRAMES = bakedJson.chars

/** Character choice as portraits (first frame of each idle strip). */
export function CharacterPicker(): React.JSX.Element {
  const character = useSyncExternalStore(subscribeCharacter, getCharacter)
  const packs = usePacks()
  return (
    <div className="mp-portraits" role="group" aria-label="Character" data-testid="mascot-character">
      {MASCOT_CHARACTERS.map((c) => (
        <button key={c} type="button" className="mp-portrait" data-testid={`mascot-character-${c}`} aria-pressed={character === c} onClick={() => setCharacter(c)}>
          <span className="mp-art" style={{ backgroundImage: `url("${ART[c]}")`, backgroundSize: `${FRAMES[c].clips.idle * 100}% 100%` }} />
          <span className="mp-portrait-name">{CHARACTER_LABELS[c]}</span>
        </button>
      ))}
      {packs.map((p) => (
        <button key={p.id} type="button" className="mp-portrait" data-testid={`mascot-character-${p.id}`} aria-pressed={character === p.id} onClick={() => setCharacter(p.id)}>
          <span className="mp-art" style={p.portrait ? { backgroundImage: `url("${p.portrait}")`, backgroundSize: 'cover' } : undefined} />
          <span className="mp-portrait-name">{p.manifest.name}</span>
        </button>
      ))}
    </div>
  )
}

/** The live mascot on a holo floor, with its speech bubble. */
export function Stage({ test }: { test: AnimationTest }): React.JSX.Element {
  return (
    <div className="mp-stage">
      <Mascot controller={test.preview} />
      <div className="mp-floor" aria-hidden="true" />
      <SpeechBubble />
    </div>
  )
}
