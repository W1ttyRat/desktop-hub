# Phase 34 — Perch, dangle, nap, beam, dance

**Goal:** the desktop pet behaves like a desktop companion rather than a widget: she sits on the top edge of other apps'
windows, dangles and flails when picked up, tumbles when tossed, lies down and naps when you're away, beams in and out,
and sways when music plays. Each behaviour has its own sprite clips (baked in both Smooth and Pixel).
(Source: owner request 2026-11-23, behaviours chosen from the Capri reference: perch on app windows, drag dangle + toss,
lie down + sleep, beam in/out + dance. Builds on phase 33. Technique only, no Capri code or art.)

## Tasks
1. **Window tracker** (`src/main/desktop/windows.ts` + parser test): the list of visible top-level windows (handle,
   rect, title-less, minimized/maximized flag, z-order) from a long-lived PowerShell host using `EnumWindows` /
   `GetWindowRect` / DWM extended frame bounds (same pattern as `voice/host.ts` and `pcnotify/listener.ts`; no new native
   module). Polled only while the pet is visible: 4 Hz when perched, 1 Hz otherwise; nothing logged except rect counts.
   Skips cloaked windows, tool windows, the hub's own windows, full-screen apps (then the pet hides) and the shell.
2. **Perch planner** (`src/shared/perch.ts` + test): pick a perch spot on a visible window top edge (not covered by a
   window above it, on screen, not over the title-bar buttons), keep the offset while the window moves, react when the
   window moves fast (hold on, then fall), is minimized/closed/maximized (fall to the taskbar or zap away), or gets covered.
   Stroll/zap from phase 27/30 can pick a window edge as a target.
3. **Perch clips:** `perch` (legs over the edge, swinging), `perch_blink`, `perch_talk`, `perch_arrive` / `perch_leave`,
   `perch_glitch`, own facing-left art if the design is asymmetric. Overlays from phase 33 must line up.
4. **Drag + toss** (`src/shared/toss.ts` + test): while dragged play `dangle` (held by the collar, legs/arms flail,
   frown); on release measure the throw velocity, fly with gravity + light air drag, bounce once off screen edges,
   play `tossed` (tumble + glitch) and `land` on the taskbar top or a window edge. Calm mode: no tumble, short glide.
5. **Lie down + nap:** after N minutes with no input (existing idle detection) or at night quiet hours, walk/zap to the
   taskbar or a window edge and play `laydown`, then `laydown_sleep` (+ `laydown_blink`, `laydown_talk` when she speaks);
   any input or a click plays `wake` and gets up. Toggle + idle minutes in the Mascot panel.
6. **Beam in/out:** app start, restore from tray and pet show use `arrive`; hide/quit uses `leave` (phase-33 clips);
   zap travel keeps its effect but uses the arrive/leave frames for the reveal.
7. **Dance to music:** detect "media is playing" via Windows `GlobalSystemMediaTransportControlsSessionManager` in the
   PowerShell host (playback status only, never titles); while playing, idle becomes `dance` and perch becomes
   `perch_music` (sway on a fixed tempo, no beat analysis). Toggle in the Mascot panel, off in calm mode.
8. **Settings:** Mascot panel gets "Perch on windows", "Nap when I'm away" (+ minutes), "Dance when music plays";
   all three default on; calm mode turns dance off.
9. **Docs:** mascot README + style brief (new clips and anchors), DECISIONS (window tracking approach, privacy: no
   titles/process names stored or sent), ARCHITECTURE (new main module + IPC channels in `src/shared/ipc.ts`).

## Files touched
`src/main/desktop/` (new: window + media host), `src/main/windows/pet.ts`, `src/shared/perch.ts`, `src/shared/toss.ts`,
`src/shared/ipc.ts`, `src/preload/`, `src/renderer/src/mascot/` (player states, roam/pet glue, settings),
`src/renderer/src/mascot/art/drawShard.ts` + `scripts/bake-mascot.ts` (new clips), `resources/mascot/**`, docs.

## Constraints
The pet never steals focus, never blocks clicks outside her own pixels, and never writes to other apps' windows (read
rects only). No window titles, process names or media titles are stored, logged or sent. Multi-monitor and mixed DPI
must work (reuse `petPosition.ts` clamping). CPU: tracker polls only while the pet is visible.

## Done check
- [x] She perches on a window top edge, rides along when you drag that window, falls when it moves fast, minimizes or closes
- [x] Never perches on full-screen apps, cloaked/tool windows, the hub itself, or under another window
- [x] Drag shows dangle; a throw tumbles, bounces and lands on the taskbar/window edge; calm mode glides
- [x] Idle for N minutes → lies down and naps; input wakes her up
- [x] Beams in on start/restore and out on hide
- [x] Music playing → dance / perch_music; stops when paused; toggle works
- [x] 2 monitors with different DPI; Vitest (perch, toss, parsers), typecheck, build green; CPU noted

Done with the caveats in docs/STATUS.md (live checks open: real throw, wake by input, music, full-screen app, mixed DPI, CPU).
