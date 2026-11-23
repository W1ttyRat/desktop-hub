# Phase 10 — Voice (later)

**Goal:** push-to-talk voice in and out.

## Tasks
- Push-to-talk STT; TTS for replies
- Viseme stream → `visemeIndex` mascot input

## Files touched
`src/main/voice/*`, `src/renderer/src/hud/Voice*`, `src/renderer/src/mascot/*`

## Done check
- [x] Reply is spoken with mouth movement (live in Electron: real Claude reply → 17 visemes, mascot talking → idle)
- [x] Spoken prompt reaches the session: WAV loopback recognizes synthesized speech and the transcript goes through `sessions.send`. Real microphone by hand: still to do
