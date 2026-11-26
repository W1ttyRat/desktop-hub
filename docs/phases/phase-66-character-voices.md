# Phase 66: Character voices

Goal: each character has its own natural voice from an offline neural TTS.

## Tasks
- [ ] Compare Kokoro and Piper: quality, size, speed on this PC, how they run from Electron, and the current licence of
      the engine and of each voice (only redistributable voices; no copies of real people or existing characters)
- [ ] Make samples so the user picks one voice per character; ask before downloading models
- [ ] Plug into the existing voice settings; Windows speech stays as the fallback; the talking animation follows the audio
- [ ] Models are not committed to git; decide between download on first use and bundling, and note the installer size

## Files
`src/shared/voice.ts` (has NUL bytes, see the Edit tool limits), `src/main/voice/`,
`src/renderer/src/hud/VoiceControls.tsx`, `useVoiceReplies.ts`, `voiceSettings.ts`, `.gitignore`, build config

## Done check
- [ ] User picked and heard all three in dev and in a packaged build; works offline
- [ ] typecheck and tests green; docs updated
