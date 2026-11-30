// The "Hey <mascot>" switch and its listener. Off until the user turns it on; it is remembered across runs.
import { useEffect, useRef, useState, useSyncExternalStore } from 'react'
import { characterWakePhrase } from '@shared/voice/speech'
import { getCharacter, subscribeCharacter } from '../../mascot/characters'
import { packById, usePacks } from '../../mascot/packs'
import { openMic, type Mic } from './micCapture'
import { pttActive, reportMic } from './micLights'
import { WakeSession } from './wakeSession'

const KEY = 'voice.wakeWord'
const listeners = new Set<() => void>()
const subscribe = (fn: () => void): (() => void) => {
  listeners.add(fn)
  return () => listeners.delete(fn)
}

function read(): boolean {
  try {
    return localStorage.getItem(KEY) === '1'
  } catch {
    return false
  }
}

let state: { enabled: boolean; note: string | null } = { enabled: read(), note: null }

function update(patch: Partial<typeof state>): void {
  state = { ...state, ...patch }
  listeners.forEach((l) => l())
}

export function setWakeWord(enabled: boolean): void {
  try {
    localStorage.setItem(KEY, enabled ? '1' : '0')
  } catch {
    /* storage unavailable: applies for this run only */
  }
  update({ enabled, note: null })
}

export const useWakeWordState = (): typeof state => useSyncExternalStore(subscribe, () => state)

const message = (e: unknown): string => (e instanceof Error ? e.message : String(e))

/** Whether the speech recognition download is installed. */
export function useSpeechModelReady(): boolean {
  const [ready, setReady] = useState(false)
  useEffect(() => {
    const off = window.hub.voice.onEvent((e) => {
      if (e.kind === 'model' && e.model === 'speech') setReady(e.status.state === 'ready')
    })
    void window.hub.voice.modelStatus('speech').then((s) => setReady(s.state === 'ready'))
    return off
  }, [])
  return ready
}

/** The character's wake phrase. A character pack may come without one. */
export function useWakePhrase(character: string): string | undefined {
  usePacks()
  return characterWakePhrase(character, packById(character)?.manifest.voice.wake?.phrase)
}

/** Runs the wake word for the whole HUD (once, in App). `send` gets each sentence spoken after the phrase. */
export function useWakeWord(active: boolean, send: (text: string) => Promise<void>): void {
  const { enabled } = useWakeWordState()
  const ready = useSpeechModelReady()
  const character = useSyncExternalStore(subscribeCharacter, getCharacter)
  const phrase = useWakePhrase(character)
  const sendRef = useRef(send)
  sendRef.current = send

  // A note belongs to the character it happened with.
  useEffect(() => update({ note: null }), [character])

  useEffect(() => {
    if (!active || !enabled || !ready || !phrase) return
    let stopped = false
    // Main said the wake word is off: the microphone must close, also if it is still opening.
    let failed = false
    let mic: Mic | null = null
    // The mascot must not wake itself while it speaks.
    let speaking = false
    const session = new WakeSession({
      spot: (chunk) => window.hub.voice.wakeAudio(chunk),
      paused: () => speaking || pttActive(),
      light: (light) => reportMic('wake', light),
      sentence: async (samples) => {
        try {
          const text = await window.hub.voice.transcribe(samples)
          if (!text) update({ note: "Didn't catch that." })
          else await sendRef.current(text)
        } catch (e) {
          // Why the wake word stopped is the note to keep.
          if (!failed) update({ note: message(e) })
        }
      }
    })
    const off = window.hub.voice.onEvent((e) => {
      if (e.kind === 'speak-start') speaking = true
      else if (e.kind === 'speak-end' || e.kind === 'error') speaking = false
      else if (e.kind === 'wake-error') {
        failed = true
        close()
        update({ note: e.message })
      } else if (e.kind === 'wake' && session.wake()) {
        update({ note: null })
        void window.hub.voice.stopSpeaking()
        // Load Parakeet while the sentence is still being said.
        void window.hub.voice.warm().catch(() => {})
      }
    })
    const close = (): void => {
      mic?.close()
      mic = null
      reportMic('wake', 'off')
    }
    const open = async (): Promise<void> => {
      await window.hub.voice.wakeStart(character)
      if (stopped || failed) return
      const opened = await openMic((chunk) => session.feed(chunk))
      if (stopped || failed) {
        opened.close()
        return
      }
      mic = opened
      reportMic('wake', 'wake')
    }
    open().catch((e) => {
      // A start that was cancelled is allowed to fail quietly.
      if (!stopped && !failed) update({ note: message(e) })
    })
    return () => {
      stopped = true
      off()
      close()
      void window.hub.voice.wakeStop()
    }
  }, [active, enabled, ready, character, phrase])
}
