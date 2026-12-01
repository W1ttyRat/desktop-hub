import { useEffect, useRef } from 'react'
import { mouthForSapiViseme } from '@shared/voice/voice'
import { getCharacter } from '../../mascot/characters'
import { mascotDirector } from '../../mascot/director'
import { personaSpeaker } from '../../mascot/useMascotHost'
import { mascotController } from '../../mascot/MascotController'
import { ReplySpeechTracker } from './replySpeech'
import { getSpeakReplies } from './voiceSettings'

/**
 * Mounted once in App. (1) Speaks finished replies of the active tab when "speak replies" is on.
 * (2) Turns the voice host's viseme stream into mascot inputs, so the mouth follows the real audio.
 */
export function useVoiceReplies(activeTab: string | null): void {
  const active = useRef(activeTab)
  const prevActive = useRef(activeTab)
  /** Utterances started and not yet ended: only the last end event may close the bubble. */
  const pending = useRef(0)

  useEffect(() => {
    active.current = activeTab
    // Switching tabs or going Home cuts off a reply that belongs to the tab you left.
    if (prevActive.current !== activeTab) {
      void window.hub.voice.stopSpeaking()
      pending.current = 0
      personaSpeaker.endReply()
    }
    prevActive.current = activeTab
  }, [activeTab])

  useEffect(() => {
    const tracker = new ReplySpeechTracker()
    const offSession = window.hub.sessions.onEvent((e) => {
      const action = tracker.feed(e, active.current)
      if (action?.kind === 'stop') {
        void window.hub.voice.stopSpeaking()
        pending.current = 0
        personaSpeaker.endReply()
      } else if (action?.kind === 'speak' && getSpeakReplies()) {
        personaSpeaker.sayReply(action.text)
        pending.current++
        void window.hub.voice.speak(action.text, getCharacter()).catch(() => {
          pending.current = Math.max(0, pending.current - 1)
          if (pending.current === 0) personaSpeaker.endReply()
        })
      }
    })

    const offVoice = window.hub.voice.onEvent((e) => {
      switch (e.kind) {
        case 'speak-start':
          mascotController.externalVisemes = true
          mascotDirector.setSpeaking(true)
          break
        case 'viseme':
          mascotController.dispatch({ type: 'viseme', index: mouthForSapiViseme(e.id) })
          break
        case 'speak-end':
        case 'error':
          mascotController.externalVisemes = false
          mascotDirector.setSpeaking(false)
          pending.current = Math.max(0, pending.current - 1)
          if (pending.current === 0) personaSpeaker.endReply()
          mascotController.dispatch({ type: 'viseme', index: 0 })
          break
      }
    })
    return () => {
      offSession()
      offVoice()
      mascotController.externalVisemes = false
      mascotDirector.setSpeaking(false)
    }
  }, [])
}
