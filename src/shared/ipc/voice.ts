// IPC: Voice and quick-prompt contracts.
import type { VoiceEvent, DownloadId } from '../voice/voice'
import type { Live2dCharacter } from '../mascot/live2d'
import type { MicLight, SpeechEngine } from '../voice/speech'
import type { VoiceModelStatus } from '../voice/neuralSpeech'
import type { CloudSettings } from '../voice/cloud'
import type { VoiceCharacter } from '../voice/voice'
import type { HotkeySettings, HotkeyState, QuickPromptRequest } from '../ui/hotkey'

/** Cloud voice settings as the HUD sees them; the API key itself stays in main. */
export interface CloudVoiceState {
  settings: CloudSettings
  hasKey: boolean
}

/** Part of `window.hub`; see HubApi in ./index. */
export interface VoiceApi {
  voice: {
    /** Start the voice engine early (hover the mic) so the first press is not slow. */
    warm(): Promise<void>
    /** `parakeet` once its model is installed: record in the renderer and call `transcribe`. */
    engine(): Promise<SpeechEngine>
    /** Windows recognition: main opens the microphone; rejects with a readable message when unavailable. */
    startListening(): Promise<void>
    /** Windows recognition: closes the microphone and resolves with what was heard ('' = nothing). */
    stopListening(): Promise<string>
    /** Parakeet: one utterance of 16 kHz mono audio ('' = nothing heard). The audio is not stored. */
    transcribe(samples: Float32Array): Promise<string>
    /** Loads the wake-word spotter for "Hey <character>"; then feed it with `wakeAudio` and watch for `wake`. */
    wakeStart(character: Live2dCharacter): Promise<void>
    wakeAudio(samples: Float32Array): void
    wakeStop(): Promise<void>
    /** Says whether the microphone is open, for the pet's light. */
    setMicLight(light: MicLight): void
    micLight(): Promise<MicLight>
    /** Speak `text` aloud (replaces anything being spoken); events follow on `onEvent`. */
    /** `character` picks that mascot's voice profile (pitch / rate / voice); omitted = the default voice. */
    speak(text: string, character?: Live2dCharacter): Promise<void>
    /** The model downloads (default: the natural voices). `installModel` returns at once; progress comes as `model` events. */
    modelStatus(model?: DownloadId): Promise<VoiceModelStatus>
    installModel(model?: DownloadId): Promise<void>
    stopSpeaking(): Promise<void>
    onEvent(cb: (e: VoiceEvent) => void): () => void
    /** Cloud voices (Fish Audio). Every call resolves with the new state; rejects with a readable message. */
    cloud: {
      get(): Promise<CloudVoiceState>
      setEnabled(on: boolean): Promise<CloudVoiceState>
      /** `id` is a preset or custom voice id from `settings`. */
      choose(character: VoiceCharacter, id: string): Promise<CloudVoiceState>
      /** Saves the API key (null or '' removes it). */
      setKey(key: string | null): Promise<CloudVoiceState>
      /** Adds a voice from a Fish voice id or model link. */
      addById(label: string, input: string): Promise<CloudVoiceState>
      /** Opens a file picker in main, uploads the recording as a private voice. Resolves null when cancelled. */
      addFromFile(label: string, transcript: string): Promise<CloudVoiceState | null>
      remove(id: string): Promise<CloudVoiceState>
    }
  }
  quick: {
    getHotkey(): Promise<HotkeyState>
    /** Save + (re)register the global hotkey; resolves with whether the OS granted it. */
    setHotkey(s: HotkeySettings): Promise<HotkeyState>
    /** Quick window: send `text` to the project's session in the HUD, then close the window. */
    submit(req: QuickPromptRequest): Promise<void>
    /** HUD: open the quick-prompt window (same as the hotkey; works when the hotkey is off or taken). */
    open(): void
    /** Quick window: close without sending. */
    hide(): void
    /** Quick window: fires each time it is shown (reset + refocus). */
    onShown(cb: () => void): () => void
    /** HUD side: a prompt arrived from the quick window. */
    onPrompt(cb: (req: QuickPromptRequest) => void): () => void
  }
}

export const voiceChannels = {
  voiceWarm: 'voice:warm',
  voiceListenStart: 'voice:listen-start',
  voiceListenStop: 'voice:listen-stop',
  voiceEngine: 'voice:engine',
  voiceTranscribe: 'voice:transcribe',
  voiceWakeStart: 'voice:wake-start',
  voiceWakeAudio: 'voice:wake-audio',
  voiceWakeStop: 'voice:wake-stop',
  voiceMicSet: 'voice:mic-set',
  voiceMicGet: 'voice:mic-get',
  voiceSpeak: 'voice:speak',
  voiceStopSpeak: 'voice:stop-speak',
  voiceModelStatus: 'voice:model-status',
  voiceModelInstall: 'voice:model-install',
  voiceEvent: 'voice:event',
  voiceCloudGet: 'voice:cloud-get',
  voiceCloudSetEnabled: 'voice:cloud-set-enabled',
  voiceCloudChoose: 'voice:cloud-choose',
  voiceCloudSetKey: 'voice:cloud-set-key',
  voiceCloudAddById: 'voice:cloud-add-by-id',
  voiceCloudAddFromFile: 'voice:cloud-add-from-file',
  voiceCloudRemove: 'voice:cloud-remove',
  quickGetHotkey: 'quick:get-hotkey',
  quickSetHotkey: 'quick:set-hotkey',
  quickSubmit: 'quick:submit',
  quickOpen: 'quick:open',
  quickHide: 'quick:hide',
  quickShown: 'quick:shown',
  quickPrompt: 'quick:prompt'
} as const
