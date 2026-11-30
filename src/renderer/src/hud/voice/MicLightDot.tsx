// The light that shows the microphone is open: dim while waiting for the wake word, bright while taking down speech.
import { useEffect, useState } from 'react'
import type { MicLight } from '@shared/voice/speech'

export function MicLightDot({ onClick }: { onClick?: () => void }): React.JSX.Element | null {
  const [light, setLight] = useState<MicLight>('off')

  useEffect(() => {
    let seen = false
    const off = window.hub.voice.onEvent((e) => {
      if (e.kind !== 'mic') return
      seen = true
      setLight(e.light)
    })
    // A window opened while the microphone is already on asks once.
    void window.hub.voice.micLight().then((l) => !seen && setLight(l))
    return off
  }, [])

  if (light === 'off') return null
  const text = light === 'listening' ? 'Microphone on: listening to you' : 'Microphone on: waiting for the wake word'
  return onClick ? (
    <button className={`mic-light ${light}`} title={`${text}. Click to turn the wake word off.`} aria-label={text} onClick={onClick} />
  ) : (
    <span className={`mic-light ${light}`} title={text} role="status" aria-label={text} />
  )
}
