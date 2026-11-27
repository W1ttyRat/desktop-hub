# Status

**Next up:** [phase 69](phases/phase-69-session-worktrees.md). The by-hand items of phases 42-53, 66 and 67 and
[OPEN-ITEMS.md](OPEN-ITEMS.md) stay open.

Phases 0-39 are built (old phase files are in git history). Their unchecked by-hand tests are in
[OPEN-ITEMS.md](OPEN-ITEMS.md).

## Live2D poses (phases 41-48, Shard first)
Base: the `live2d` style from [phase 40](phases/phase-40-live2d-style.md) (Shard and Volt).
- [x] 41 Shard hand check (gaze, drag springs, click and drag, perch / sleep switching)
- [ ] 42 Shard walk: built, seen walking in dev (2026-11-26); pet stroll and the hair-lock side swap open
- [ ] 43 Shard perch: built, drawn in dev (2026-11-26); real window-edge perch, seated hit-test and packaged run open
- [ ] 44 Shard lie down and sleep: built, still frames checked in dev (2026-11-26); real nap / wake, roaming nap and packaged run open
- [ ] 45 Volt hand check: pre-checked over CDP and two texture faults fixed (2026-11-26); hand check open
- [ ] 46 Volt walk: built, seen walking in dev (2026-11-26); pet stroll, run and the by-eye done check open
- [ ] 47 Volt perch: built, drawn in dev (2026-11-26); real window-edge perch, pet click-through and packaged run open
- [ ] 48 Volt lie down and sleep: built, still frames checked in dev (2026-11-26); real nap / wake, roaming nap and packaged nap open

## Nyx Live2D (phases 49-53, in order)
- [x] [49 Nyx art](phases/phase-49-nyx-live2d-art.md)
- [ ] [50 Nyx standing model](phases/phase-50-nyx-live2d-model.md): built, checked in dev and packaged build made (2026-11-26); faint crown rim on head turns, by-hand items open
- [ ] [51 Nyx walk](phases/phase-51-nyx-live2d-walk.md): built, roaming walk seen in dev and packaged build made (2026-11-26); pet
  stroll, the packaged run and the by-eye check of the motion (swap, foot slide) open
- [ ] [52 Nyx perch](phases/phase-52-nyx-live2d-perch.md): built, real window-edge perch checked in dev and packaged build
  made (2026-11-26); by-eye check on screen and the packaged run open
- [ ] [53 Nyx lie down and sleep](phases/phase-53-nyx-live2d-lie-sleep.md): built, forced-idle nap and wake checked in dev
  (pet window, roaming layer) and packaged build made (2026-11-26); by-eye check on screen and the packaged run open

## Projects and UI freedom (phases 54-58, independent of Nyx)
- [x] [54 Project list sorting and filters by activity](phases/phase-54-project-list-activity.md): checked over CDP with the
  real project list (2026-11-26); by-hand mouse checks in OPEN-ITEMS
- [x] [55 UI scale, appearance, window memory](phases/phase-55-ui-scale-appearance.md): checked over CDP on the built app
  (2026-11-26); by-hand checks in OPEN-ITEMS
- [x] [56 Resizable and rearrangeable shell](phases/phase-56-resizable-layout.md): checked over CDP on the built app
  (2026-11-26); by-hand checks in OPEN-ITEMS
- [x] [57 Customizable panels and project cards](phases/phase-57-custom-panels-cards.md): checked over CDP on the built app
  (2026-11-26); by-hand checks in OPEN-ITEMS
- [x] [58 Free mascot and pet size and position](phases/phase-58-mascot-size-position.md): checked over CDP in dev on two
  monitors (125% and 100%), public build made (2026-11-26); by-hand checks in OPEN-ITEMS

## Fixes, features and design (phases 59-68, in order)
- [x] [59 Mascot and pet bugs](phases/phase-59-mascot-bugs.md): pet sizes and side clipping checked over CDP on the
  built app (2026-11-26); real music stop and by-eye checks in OPEN-ITEMS
- [x] [60 Mascot page test controls and wording](phases/phase-60-mascot-test-controls.md): every button captured over CDP in
  dev on both targets (Nyx Live2D, 2026-11-26); by-eye checks in OPEN-ITEMS
- [x] [61 Terminal in a project session](phases/phase-61-session-terminal.md): checked over CDP in dev with two project
  sessions (2026-11-26)
- [x] [62 Break timer](phases/phase-62-break-timer.md): a 1 minute break started, cancelled and finished over CDP in dev
  with the HUD open and minimized (signed out, 2026-11-26); Mascot page fields and by-hand checks in OPEN-ITEMS
- [x] [63 Watching video and listening to music](phases/phase-63-watch-and-listen.md): video play / pause / stop timed over
  CDP in dev (about 1-3 s), music start seen, effects checked with the test buttons (2026-11-26); real music pause, perched
  and full-screen checks in OPEN-ITEMS
- [x] [64 Better happy and worried animations](phases/phase-64-mood-animations.md): both variants of all four moods
  captured over CDP in dev (Shard, Volt, Nyx Live2D and Shard Smooth, 2026-11-26); by-eye checks in OPEN-ITEMS
- [x] [65 Character signature effects](phases/phase-65-signature-effects.md): all three checked over CDP in dev
  (2026-11-26); packaged idle CPU / RAM, desktop pet and by-eye checks in OPEN-ITEMS
- [ ] [66 Character voices](phases/phase-66-character-voices.md): built with placeholder voices; model download and all
  three voices checked by events over CDP in dev and the packaged build (2026-11-26); listening, offline and by-eye
  checks in OPEN-ITEMS
- [x] [67 Subpage design and the Mascot page](phases/phase-67-design-mockups.md): all three designs built with a
  switch; no sideways overflow at 75-175% and settings save, checked over CDP in dev (2026-11-26); by-eye checks in
  OPEN-ITEMS
- [x] [68 Design for the other subpages](phases/phase-68-design-rollout.md): every subpage opened in all 3 themes, no
  sideways overflow; layout edit, a preset and compact density checked over CDP in dev (2026-11-26)

## Ideas from similar apps (phases 69-81, in order)
- [ ] [69 Session worktrees](phases/phase-69-session-worktrees.md)
- [ ] [70 React to Claude sessions outside the hub](phases/phase-70-outside-sessions.md)
- [ ] [71 Better speech recognition and a wake word](phases/phase-71-speech-recognition.md)
- [ ] [72 Mascot bond](phases/phase-72-mascot-bond.md)
- [ ] [73 Mini-games with the mascot](phases/phase-73-mini-games.md)
- [ ] [74 Character packs](phases/phase-74-character-packs.md)
- [ ] [75 Permission presets](phases/phase-75-permission-presets.md)
- [ ] [76 Rewind](phases/phase-76-rewind.md)
- [ ] [77 Images in chat](phases/phase-77-chat-images.md)
- [ ] [78 Taskbar signals](phases/phase-78-taskbar-signals.md)
- [ ] [79 Changes after each turn](phases/phase-79-turn-diff.md)
- [ ] [80 First-run setup](phases/phase-80-first-run.md)
- [ ] [81 Animated mascot replies](phases/phase-81-animated-replies.md)

## Standalone Live2D pets
`shard-pet/` and `volt-pet/` run on their own; they are not part of the hub mascot system.
