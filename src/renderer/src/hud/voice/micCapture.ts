// Opens the default microphone as 16 kHz mono chunks. The audio is only passed on, never recorded to disk.
import { SPEECH_SAMPLE_RATE } from '@shared/voice/speech'
import workletUrl from './micWorklet.js?url&no-inline'

export interface Mic {
  close(): void
}

export async function openMic(onChunk: (samples: Float32Array) => void): Promise<Mic> {
  let stream: MediaStream
  try {
    stream = await navigator.mediaDevices.getUserMedia({ audio: { channelCount: 1, echoCancellation: true, noiseSuppression: true } })
  } catch (e) {
    throw new Error(`The microphone could not be opened (${e instanceof Error ? e.message : String(e)}).`)
  }
  // The context resamples the microphone to the model's rate.
  const context = new AudioContext({ sampleRate: SPEECH_SAMPLE_RATE })
  const close = (): void => {
    stream.getTracks().forEach((t) => t.stop())
    if (context.state !== 'closed') void context.close()
  }
  try {
    await context.audioWorklet.addModule(workletUrl)
    const node = new AudioWorkletNode(context, 'mic-chunks', { numberOfOutputs: 0 })
    node.port.onmessage = (e: MessageEvent<Float32Array>) => onChunk(e.data)
    context.createMediaStreamSource(stream).connect(node)
  } catch (e) {
    close()
    throw e
  }
  return { close }
}
