# Phase 27 — A living mascot (character that moves around the app)

**Goal:** the mascot stops being a panel widget and becomes a character that lives in the app, walks around, watches
what you do, asks questions and makes remarks, and keeps doing so on the desktop when the HUD is minimized.
It should feel alive. (Source: user notes, 2026-11-23. Builds on phases 5–9, 24, 26.)

## Tasks
- **Free-roaming character layer:** a transparent overlay above the HUD content (click-through except the character)
  where the mascot walks/jumps/perches on panel edges, tab bar, title bar; knows panel rectangles (from the layout grid).
- **Behavior system:** small state machine of idle behaviors (wander, sit on an edge, peek, stretch, nap, look at
  cursor, inspect a panel), weighted by activity and mood; smooth transitions, not teleporting.
- **Watches what you do (privacy-safe, in-memory):** reacts to which page/panel/tab is open, session running,
  git dirty, todo added, errors. Points at / walks to the relevant panel. No input logging, no screenshots.
- **Asks and remarks:** occasional questions ("Want me to start a session for that todo?") with buttons, and
  comments; goes through `ReactionGate` with a "quiet / normal / chatty" setting; Claude-written lines stay optional.
- **Continuity across modes:** same character state when the HUD minimizes → desktop pet (walks out to the
  corner / roams the desktop edge) and back; animations remain at low CPU (frame cap, pause when hidden).
- **More animation:** richer set (walk, run, sit, sleep, wave, think, surprised) for the canvas Shard renderer; Rive
  path unchanged.

## Files touched
`src/renderer/src/mascot/` (behavior, roaming layer, animations), `src/main/windows/` (pet handoff),
`src/shared/` (mascot state sync), `docs/mascot-style.md`, `docs/ARCHITECTURE.md`

## Done check
- [x] (code + tests; live look open) Mascot walks across the HUD, avoids blocking clicks, sits on panels
- [x] (code + tests; live look open) Reacts to the opened page / running session / dirty git with a visible move + line
- [x] (code + tests; live look open) Question prompts with buttons work and are throttled
- [x] (code; live look open) Minimize → continues as the pet with the same mood; restore → returns
- [ ] CPU measured idle and roaming (NOT done); Vitest for behavior selection + gate; typecheck
