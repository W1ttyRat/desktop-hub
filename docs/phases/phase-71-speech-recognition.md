# Phase 71: Better speech recognition and a wake word

Goal: voice input that hears you well, fully local, plus a hands-free wake word.

## Tasks
- [ ] Replace System.Speech recognition with Parakeet through sherpa-onnx (Node bindings, in a worker). Model (~600 MB)
      downloads on first use with progress, like the voice models in phase 66. System.Speech stays as the fallback
- [ ] Wake word ("Hey <mascot name>") with sherpa-onnx keyword spotting, off by default; a light on the pet while the
      mic listens; never records or stores audio
- [ ] Push-to-talk hotkey keeps working

## Files
`src/main/voice/host.ts`, `voiceIpc.ts`, `voiceModel.ts`, new `src/main/voice/recognizer.ts`,
`src/renderer/src/hud/VoiceControls.tsx`, `src/shared/voice.ts`, `src/shared/ipc.ts`

## Done check
- [ ] Recognizes a test WAV and live speech; wake word starts listening; works offline after download
- [ ] typecheck and tests green; docs updated
