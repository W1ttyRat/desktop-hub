// AudioWorklet that hands the microphone's audio to the page in 100 ms mono chunks (at 16 kHz).
const CHUNK = 1600

class MicChunks extends AudioWorkletProcessor {
  buffer = new Float32Array(CHUNK)
  length = 0

  process(inputs) {
    const channel = inputs[0]?.[0]
    if (channel) {
      for (const sample of channel) {
        this.buffer[this.length++] = sample
        if (this.length === CHUNK) {
          this.port.postMessage(this.buffer.slice())
          this.length = 0
        }
      }
    }
    return true
  }
}

registerProcessor('mic-chunks', MicChunks)
