// The button and progress line for the natural voices' one-time download; hidden once they are installed.
import { useEffect, useState } from 'react'
import { VOICE_MODEL_MB, type VoiceModelStatus } from '@shared/neuralSpeech'

export function NaturalVoices(): React.JSX.Element | null {
  const [status, setStatus] = useState<VoiceModelStatus | null>(null)

  useEffect(() => {
    const off = window.hub.voice.onEvent((e) => {
      if (e.kind === 'model') setStatus(e.status)
    })
    void window.hub.voice.modelStatus().then(setStatus)
    return off
  }, [])

  if (!status || status.state === 'ready') return null
  if (status.state === 'downloading') return <span className="dim">Downloading voices {status.percent}%</span>
  if (status.state === 'installing') return <span className="dim">Installing voices…</span>
  return (
    <>
      <button
        className="btn"
        onClick={() => void window.hub.voice.installModel()}
        title="One-time download from GitHub, then works offline. Until then Windows speech is used."
      >
        Get natural voices ({VOICE_MODEL_MB} MB)
      </button>
      {status.state === 'error' && <span className="error">{status.message}</span>}
    </>
  )
}
