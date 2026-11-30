import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from 'react'
import { joinChunks, wakePhrase } from '@shared/voice/speech'
import { isVoiceCharacter } from '@shared/voice/voice'
import { getCharacter, subscribeCharacter } from '../../mascot/characters'
import { packById, usePacks } from '../../mascot/packs'
import { ModelDownload } from './ModelDownload'
import { openMic, type Mic } from './micCapture'
import { reportMic } from './micLights'
import { setSpeakReplies, useSpeakReplies } from './voiceSettings'
import { setWakeWord, useSpeechModelReady, useWakeWordState } from './wakeWord'

interface Props {
  disabled: boolean
  /** Called with the recognized text when the mic is released (never empty). */
  onTranscript: (text: string) => void
}

type Phase = 'idle' | 'starting' | 'listening' | 'transcribing'

/** Starts one push-to-talk take with whichever recognizer is available; the returned function ends it with the text. */
async function startTake(): Promise<() => Promise<string>> {
  if ((await window.hub.voice.engine()) === 'windows') {
    await window.hub.voice.startListening()
    return () => window.hub.voice.stopListening()
  }
  const chunks: Float32Array[] = []
  const mic: Mic = await openMic((c) => chunks.push(c))
  return () => {
    mic.close()
    return window.hub.voice.transcribe(joinChunks(chunks))
  }
}

/** Hold-to-talk mic button, the wake word switch and the "speak replies" switch. */
export function VoiceControls({ disabled, onTranscript }: Props): React.JSX.Element {
  const [phase, setPhase] = useState<Phase>('idle')
  const [note, setNote] = useState<string | null>(null)
  const speak = useSpeakReplies()
  const wake = useWakeWordState()
  const speechReady = useSpeechModelReady()
  const character = useSyncExternalStore(subscribeCharacter, getCharacter)
  // The press can end before the microphone finished opening; remember it so we close it right after.
  const held = useRef(false)
  const take = useRef<(() => Promise<string>) | null>(null)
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
      const finish = take.current
      take.current = null
      const result = finish?.()
      reportMic('ptt', 'off')
      const text = ((await result) ?? '').trim()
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
    reportMic('ptt', 'listening')
    try {
      take.current = await startTake()
    } catch (e) {
      held.current = false
      reportMic('ptt', 'off')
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
  // Nor must closing the tab.
  useEffect(
    () => () => {
      if (!take.current) return
      void take.current().catch(() => {})
      take.current = null
      reportMic('ptt', 'off')
    },
    []
  )

  usePacks()
  // A character pack may come without a wake phrase.
  const phrase = isVoiceCharacter(character) ? wakePhrase(character) : packById(character)?.manifest.voice.wake?.phrase
  const wakeTitle = !phrase
    ? 'This character has no wake phrase'
    : speechReady
      ? `Say "${phrase}", then your prompt. The microphone stays on while this is checked; audio is processed on this PC and never stored.`
      : 'Needs the better speech recognition download'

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
      <label
        className="row dim"
        title={wakeTitle}
      >
        <input type="checkbox" checked={wake.enabled} disabled={!speechReady || !phrase} onChange={(e) => setWakeWord(e.target.checked)} />
        {phrase ? `Wake word "${phrase}"` : 'Wake word'}
      </label>
      <ModelDownload model="speech" />
      <label className="row dim" title="Read Claude's final answer aloud">
        <input type="checkbox" checked={speak} onChange={(e) => setSpeakReplies(e.target.checked)} />
        Speak replies
      </label>
      {speak && <ModelDownload model="voices" />}
      {note && <span className="error">{note}</span>}
    </div>
  )
}
