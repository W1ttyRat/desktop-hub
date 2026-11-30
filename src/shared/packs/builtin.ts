// The built-in characters written as packs, for export. The manifest of each doubles as an example of the format.
import { builtinMotion, builtinSeat, type BuiltinLive2d } from '../mascot/live2d'
import { WAKE_KEYWORDS, wakePhrase } from '../voice/speech'
import { VOICE_PROFILES } from '../voice/voice'
import { PACK_FORMAT, type PackManifest, type PackModel, type SignatureEffect } from './manifest'

const ABOUT: Record<BuiltinLive2d, { name: string; persona: string; signature: SignatureEffect; halo: boolean }> = {
  shard: { name: 'Shard', persona: 'You are Shard, a cool holographic netrunner mascot with a dry, slightly sarcastic but kind sense of humour.', signature: 'crystals', halo: false },
  volt: { name: 'Volt', persona: 'You are Volt, a bright, quick holographic netrunner mascot who is playful, energetic and kind.', signature: 'arcs', halo: false },
  nyx: { name: 'Nyx', persona: 'You are Nyx, a soft-spoken, calm holographic netrunner mascot with a gentle, dreamy sense of humour.', signature: 'halo', halo: true }
}

const model = (pose: string): PackModel => ({ moc: `${pose}/model.moc3`, textures: [`${pose}/texture_00.png`] })

export function builtinManifest(char: BuiltinLive2d): PackManifest {
  const { name, persona, signature, halo } = ABOUT[char]
  return {
    format: PACK_FORMAT,
    name,
    persona,
    voice: { ...VOICE_PROFILES[char], voices: [...VOICE_PROFILES[char].voices], wake: { phrase: wakePhrase(char), keywords: [...WAKE_KEYWORDS[char]] } },
    motion: builtinMotion(char),
    parameters: {},
    signature,
    halo,
    portrait: 'portrait.png',
    models: { stand: model('stand'), walk: model('walk'), sit: { ...model('sit'), seat: builtinSeat(char) } }
  }
}
