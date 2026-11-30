# Status

**Next up:** [phase 74](https://github.com/W1ttyRat/desktop-hub/issues/5). Phases not yet started are
[GitHub issues](https://github.com/W1ttyRat/desktop-hub/issues?q=is%3Aissue+label%3Aphase); their progress is tracked
there, not here. The by-hand items of phases 42-53, 66 and 67 and [OPEN-ITEMS.md](OPEN-ITEMS.md) stay open.

Phases 0-39 are built (files of finished phases are in git history). Their unchecked by-hand tests are in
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
- [x] 49 Nyx art
- [ ] [50 Nyx standing model](phases/phase-50-nyx-live2d-model.md): built, checked in dev and packaged build made (2026-11-26); faint crown rim on head turns, by-hand items open
- [ ] [51 Nyx walk](phases/phase-51-nyx-live2d-walk.md): built, roaming walk seen in dev and packaged build made (2026-11-26); pet
  stroll, the packaged run and the by-eye check of the motion (swap, foot slide) open
- [ ] [52 Nyx perch](phases/phase-52-nyx-live2d-perch.md): built, real window-edge perch checked in dev and packaged build
  made (2026-11-26); by-eye check on screen and the packaged run open
- [ ] [53 Nyx lie down and sleep](phases/phase-53-nyx-live2d-lie-sleep.md): built, forced-idle nap and wake checked in dev
  (pet window, roaming layer) and packaged build made (2026-11-26); by-eye check on screen and the packaged run open

## Projects and UI freedom (phases 54-58, independent of Nyx)
- [x] 54 Project list sorting and filters by activity: checked over CDP with the
  real project list (2026-11-26); by-hand mouse checks in OPEN-ITEMS
- [x] 55 UI scale, appearance, window memory: checked over CDP on the built app
  (2026-11-26); by-hand checks in OPEN-ITEMS
- [x] 56 Resizable and rearrangeable shell: checked over CDP on the built app
  (2026-11-26); by-hand checks in OPEN-ITEMS
- [x] 57 Customizable panels and project cards: checked over CDP on the built app
  (2026-11-26); by-hand checks in OPEN-ITEMS
- [x] 58 Free mascot and pet size and position: checked over CDP in dev on two
  monitors (125% and 100%), public build made (2026-11-26); by-hand checks in OPEN-ITEMS

## Fixes, features and design (phases 59-68, in order)
- [x] 59 Mascot and pet bugs: pet sizes and side clipping checked over CDP on the
  built app (2026-11-26); real music stop and by-eye checks in OPEN-ITEMS
- [x] 60 Mascot page test controls and wording: every button captured over CDP in
  dev on both targets (Nyx Live2D, 2026-11-26); by-eye checks in OPEN-ITEMS
- [x] 61 Terminal in a project session: checked over CDP in dev with two project
  sessions (2026-11-26)
- [x] 62 Break timer: a 1 minute break started, cancelled and finished over CDP in dev
  with the HUD open and minimized (signed out, 2026-11-26); Mascot page fields and by-hand checks in OPEN-ITEMS
- [x] 63 Watching video and listening to music: video play / pause / stop timed over
  CDP in dev (about 1-3 s), music start seen, effects checked with the test buttons (2026-11-26); real music pause, perched
  and full-screen checks in OPEN-ITEMS
- [x] 64 Better happy and worried animations: both variants of all four moods
  captured over CDP in dev (Shard, Volt, Nyx Live2D and Shard Smooth, 2026-11-26); by-eye checks in OPEN-ITEMS
- [x] 65 Character signature effects: all three checked over CDP in dev
  (2026-11-26); packaged idle CPU / RAM, desktop pet and by-eye checks in OPEN-ITEMS
- [ ] [66 Character voices](phases/phase-66-character-voices.md): built with placeholder voices; model download and all
  three voices checked by events over CDP in dev and the packaged build (2026-11-26); listening, offline and by-eye
  checks in OPEN-ITEMS
- [x] 67 Subpage design and the Mascot page: all three designs built with a
  switch; no sideways overflow at 75-175% and settings save, checked over CDP in dev (2026-11-26); by-eye checks in
  OPEN-ITEMS
- [x] 68 Design for the other subpages: every subpage opened in all 3 themes, no
  sideways overflow; layout edit, a preset and compact density checked over CDP in dev (2026-11-26)

## Ideas from similar apps (phases 69-81, in order)
- [x] 69 Session worktrees: typecheck and tests green; new branch, separate folders, merge and remove checked over CDP in
  dev on a scratch repo (2026-11-30)
- [x] 70 React to Claude sessions outside the hub: typecheck and tests green; a terminal `claude -p` run showed in the
  task list and moved the pet (thinking, worried, happy), hook on / off checked on a scratch settings copy, over CDP in
  dev (2026-11-30); interactive session and by-eye checks in OPEN-ITEMS
- [x] 71 Better speech recognition and a wake word: typecheck and tests green; the real models read test WAVs, and
  in the built app (fake microphone, over CDP) the download, wake word, pet light and a run with the app's network
  blocked worked (2026-11-30); real microphone checks in OPEN-ITEMS
- [x] 72 Mascot bond: typecheck and tests green; head pats, bond changes and mischief checked over CDP in dev (2026-11-30); by-hand checks in OPEN-ITEMS
- [x] 73 Mini-games with the mascot: typecheck and tests green; over CDP in the built app (2026-11-30) tic-tac-toe was
  won, lost and drawn, chess was won on easy and lost on hard in full games and drawn from a position one move before
  the end, the longest frame gap while the engine searched was 34 ms, and drag, undo and "Play" from both break cards
  worked. The packaged app's engine answered too. By-hand checks in OPEN-ITEMS
- 74-81: GitHub issues #5-#12, in the same order

## Standalone Live2D pets
`shard-pet/` and `volt-pet/` run on their own; they are not part of the hub mascot system.
