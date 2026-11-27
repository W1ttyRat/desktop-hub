# Phase 81: Animated mascot replies

Goal: the mascot looks like it is really talking.

## Tasks
- [ ] Speech bubble text appears word by word, timed to the voice (word timings from the synth, or an even rate when
      voice is off)
- [ ] Lip-sync: drive the Live2D mouth parameter from the audio volume while speaking
- [ ] Works on the pet and on the Mascot page; reduced-motion setting shows text at once

## Files
`src/renderer/src/mascot/SpeechBubble.tsx`, `speaker.ts`, `live2d/live2dPlayer.ts`, `src/main/voice/synth.ts`,
`src/renderer/src/hud/useVoiceReplies.ts`

## Done check
- [ ] All characters: text and mouth follow the voice; no drift on long replies
- [ ] typecheck and tests green; docs updated
