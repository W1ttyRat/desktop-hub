# Phase 63: Watching video and listening to music

Goal: the mascot visibly watches videos and visibly listens to music.

## Tasks
- [x] First, a short test: log the media type Windows reports for YouTube in Edge and Chrome, VLC, the Windows player and
      Spotify. Read the type only, never titles. If browsers report video as music, stop and ask before reading the
      playing app's name
- [x] Watch pose while a video plays (panel, roaming and pet), also seated / perched
- [x] Music: floating note effects around the mascot together with the dance or perch pose, in the app as well as on the
      pet (today only the pet reacts)
- [x] Separate toggles for video and music; off in calm mode; walking and dragging keep priority
- [x] Option "stay during full-screen video", off by default (off: the pet hides as today)
- [x] Test buttons for both in the phase 60 group

## Files
`src/main/desktop/hostScript.ts`, `host.ts`, `src/shared/desktop.ts`, `pose.ts`, `sprites.ts`, `live2d.ts`,
`src/main/windows/companion.ts`, `src/renderer/src/mascot/SpriteMascot.tsx`, a new effects module

## Done check
- [ ] Real video and real music, play / pause / stop: the right reaction starts and ends within a few seconds
- [x] typecheck and tests green; docs updated
