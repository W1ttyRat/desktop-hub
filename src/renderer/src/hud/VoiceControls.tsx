import { useCallback, useEffect, useRef, useState } from 'react'
import { NaturalVoices } from './NaturalVoices'
import { setSpeakReplies, useSpeakReplies } from './voiceSettings'

interface Props {
  disabled: boolean
  /** Called with the recognized text when the mic is released (never empty). */
  onTranscript: (text: string) => void
}

type Phase = 'idle' | 'starting' | 'listening' | 'transcribing'

/** Hold-to-talk mic button plus the "speak replies" switch. */
export function VoiceControls({ disabled, onTranscript }: Props): React.JSX.Element {
  const [phase, setPhase] = useState<Phase>('idle')
  const [note, setNote] = useState<string | null>(null)
  const speak = useSpeakReplies()
  // The press can end before the microphone finished opening; remember it so we close it right after.
  const held = useRef(false)
  const phaseRef = useRef<Phase>('idle')
  const set = (p: Phase): void => {
    phaseRef.current = p
    setPhase(p)
  }

  const release = useCallback(async (): Promise<void> => {
    held.current = false
    if (phaseRef.current === 'idle' || phaseRef.current === 'transcribing') return
    if (phaseRef.current === 'starting') return // press() finishes the job once the mic is open
    set('transcribing')
    try {
      const text = (await window.hub.voice.stopListening()).trim()
      if (text) onTranscript(text)
      else setNote("Didn't catch that.")
    } catch (e) {
      setNote(e instanceof Error ? e.message : String(e))
    }
    set('idle')
  }, [onTranscript])

  const press = async (): Promise<void> => {
    if (disabled || phaseRef.current !== 'idle') return
    held.current = true
    setNote(null)
    // Cut off any reply still being spoken: you are about to talk.
    void window.hub.voice.stopSpeaking()
    set('starting')
    try {
      await window.hub.voice.startListening()
    } catch (e) {
      held.current = false
      setNote(e instanceof Error ? e.message : String(e))
      set('idle')
      return
    }
    set('listening')
    if (!held.current) await release()
  }

  // Losing the window while held must not leave the microphone open.
  useEffect(() => {
    const up = (): void => void release()
    window.addEventListener('blur', up)
    window.addEventListener('pointerup', up)
    return () => {
      window.removeEventListener('blur', up)
      window.removeEventListener('pointerup', up)
    }
  }, [release])

  const label =
    phase === 'starting' ? 'Starting mic…' : phase === 'listening' ? 'Listening… release to send' : phase === 'transcribing' ? 'Thinking…' : '🎤 Hold to talk'

  return (
    <div className="voice-controls row">
      <button
        className={`btn mic${phase === 'listening' ? ' live' : ''}`}
        disabled={disabled || phase === 'transcribing'}
        onPointerEnter={() => void window.hub.voice.warm().catch(() => {})}
        onPointerDown={(e) => {
          e.preventDefault()
          void press()
        }}
        title="Hold, speak, release: your words are sent as a prompt"
      >
        {label}
      </button>
      <label className="row dim" title="Read Claude's final answer aloud">
        <input type="checkbox" checked={speak} onChange={(e) => setSpeakReplies(e.target.checked)} />
        Speak replies
      </label>
      {speak && <NaturalVoices />}
      {note && <span className="error">{note}</span>}
    </div>
  )
}
