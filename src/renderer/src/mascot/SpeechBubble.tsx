import { useEffect, useState, useSyncExternalStore } from 'react'
import { revealedText, splitWords, SPOKEN_MS_PER_WORD, TEXT_MS_PER_WORD, wordsRevealed } from '@shared/mascot/reveal'
import { reduceMotion } from '../charts/Frame'
import { personaSpeaker } from './useMascotHost'

/**
 * The mascot's speech bubble. It is only mounted next to the mascot (the Home panel), in normal flow,
 * so it can never overlap a chat transcript. `aria-live` so screen readers get the line.
 * Words appear one by one (at the speaking pace for a spoken reply); reduced motion shows the text at once.
 */
export function SpeechBubble(): React.JSX.Element {
  const line = useSyncExternalStore(personaSpeaker.subscribe, personaSpeaker.getLine)
  const text = line?.text ?? ''
  const instant = !line || line.done === true
  const spoken = line?.spoken === true
  const [reveal, setReveal] = useState({ text, count: 1 })
  // A count that belongs to an earlier text counts as 1, so a new reply never flashes in at once.
  const count = reveal.text === text ? reveal.count : 1

  useEffect(() => {
    setReveal({ text, count: 1 })
    if (instant) return
    const words = splitWords(text)
    if (reduceMotion()) {
      setReveal({ text, count: words.length })
      return
    }
    const pace = spoken ? SPOKEN_MS_PER_WORD : TEXT_MS_PER_WORD
    const start = Date.now()
    const timer = setInterval(() => {
      const n = wordsRevealed(words.length, Date.now() - start, pace)
      setReveal({ text, count: n })
      if (n >= words.length) clearInterval(timer)
    }, pace / 2)
    return () => clearInterval(timer)
  }, [text, spoken, instant])

  const shown = instant ? text : revealedText(splitWords(text), count)
  return (
    <div className="speech-slot" aria-live="polite">
      {line && (
        <div className={`speech-bubble${line.source === 'fresh' ? ' fresh' : ''}`} data-testid="speech-bubble">
          {shown}
        </div>
      )}
    </div>
  )
}
