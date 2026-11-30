// Merges what push-to-talk and the wake word are doing with the microphone into the one light main shows on the pet.
import type { MicLight } from '@shared/voice/speech'

const sources: Record<'ptt' | 'wake', MicLight> = { ptt: 'off', wake: 'off' }

export function reportMic(source: keyof typeof sources, light: MicLight): void {
  sources[source] = light
  const all = Object.values(sources)
  window.hub.voice.setMicLight(all.includes('listening') ? 'listening' : all.includes('wake') ? 'wake' : 'off')
}

/** Push-to-talk has the microphone, so the wake word ignores what it hears. */
export const pttActive = (): boolean => sources.ptt !== 'off'
