// The app's pack store (in user data) and what main needs to know about a character, built in or installed.
import { join } from 'node:path'
import { app } from 'electron'
import { LIVE2D_CHARACTERS } from '@shared/mascot/live2d'
import { builtinManifest } from '@shared/packs/builtin'
import { isPackId, type PackManifest } from '@shared/packs/manifest'
import { WAKE_KEYWORDS } from '@shared/voice/speech'
import { isVoiceCharacter, VOICE_PROFILES, type VoiceProfile } from '@shared/voice/voice'
import { createPackStore, type PackStore } from './packStore'

let store: PackStore | null = null
export const packStore = (): PackStore =>
  (store ??= createPackStore(
    join(app.getPath('userData'), 'character-packs'),
    LIVE2D_CHARACTERS.map((c) => builtinManifest(c).name)
  ))

/** The manifest of an installed pack, or null when `id` is not one. */
export async function packManifest(id: unknown): Promise<PackManifest | null> {
  if (!isPackId(id)) return null
  return packStore()
    .manifest(id)
    .catch(() => null)
}

/** How a character sounds and is woken; null for an unknown one. `keywords` is empty without a wake phrase. */
export async function characterVoice(id: unknown): Promise<{ profile: VoiceProfile; keywords: readonly string[] } | null> {
  if (isVoiceCharacter(id)) return { profile: VOICE_PROFILES[id], keywords: WAKE_KEYWORDS[id] }
  const m = await packManifest(id)
  if (!m) return null
  const { wake, ...profile } = m.voice
  return { profile, keywords: wake?.keywords ?? [] }
}
