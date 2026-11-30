// The button and progress line for a one-time model download; hidden once the models are installed.
import { useEffect, useState } from 'react'
import { VOICE_MODEL_MB, type VoiceModelStatus } from '@shared/voice/neuralSpeech'
import { SPEECH_MODEL_MB } from '@shared/voice/speech'
import type { DownloadId } from '@shared/voice/voice'

const TEXT: Record<DownloadId, { what: string; button: string; title: string }> = {
  voices: {
    what: 'voices',
    button: `Get natural voices (${VOICE_MODEL_MB} MB)`,
    title: 'One-time download from GitHub, then works offline. Until then Windows speech is used.'
  },
  speech: {
    what: 'speech recognition',
    button: `Get better speech recognition (${SPEECH_MODEL_MB} MB)`,
    title: 'One-time download from GitHub, then works offline (English). Adds the wake word. Until then Windows recognition is used.'
  }
}

export function ModelDownload({ model }: { model: DownloadId }): React.JSX.Element | null {
  const [status, setStatus] = useState<VoiceModelStatus | null>(null)

  useEffect(() => {
    const off = window.hub.voice.onEvent((e) => {
      if (e.kind === 'model' && e.model === model) setStatus(e.status)
    })
    void window.hub.voice.modelStatus(model).then(setStatus)
    return off
  }, [model])

  const text = TEXT[model]
  if (!status || status.state === 'ready') return null
  if (status.state === 'downloading') return <span className="dim">Downloading {text.what} {status.percent}%</span>
  if (status.state === 'installing') return <span className="dim">Installing {text.what}…</span>
  return (
    <>
      <button className="btn" onClick={() => void window.hub.voice.installModel(model)} title={text.title}>
        {text.button}
      </button>
      {status.state === 'error' && <span className="error">{status.message}</span>}
    </>
  )
}
