# Open items

Verified by code / tests only (or not at all); still needs a by-hand check. Delete a line when done.
Live2D items are in the phase files (40, 42-48).

## Before going public
- API-key mode (a) end to end with a real key, incl. "fresh lines" (direct Haiku call) and its usage entry.
- Public build, packaged: mode (a) with the isolated `CLAUDE_CONFIG_DIR`; run the NSIS installer UI.
- Remove mode (b) or ship only `build:public`. Review the Live2D Cubism Core licence.
- Stockfish.js (the chess opponent) is GPL-3.0: before giving the app to others, meet its terms (licence text is
  shipped; the source offer is not) or swap the engine.

## App
- Phase 56: tool output and permission-details bars in a real Claude session (not run); drag every bar with a real
  mouse; native drag of rail rows under Appearance (checked with synthetic drag events only); Ctrl+Shift+9 from a real
  keyboard (checked with `sendInputEvent`).
- Tray right-click Quit and Show; native "+ Add folder" picker.
- Global hotkey (Ctrl+Alt+H) pressed with another app focused; hold-to-talk with a real microphone.
- Click each toast (task, briefing, report); see the tray badge dot and tooltip.
- A real Outlook mail makes the mascot react.
- Auto-start in the installed app, then reboot (should start hidden in the tray).
- ntfy to a real phone: paste a topic (Home, Notifications, Phone), "Send test", then a finish / permission alert.
- Git toolbar against a real remote (force push, branch delete).
- Layout editor on the project page and on the stats panels; Statistics empty state on a fresh profile; event log
  recording during a live session.
- Usage CSV save dialog.
- Saved command terminal stays typeable, stopped reply shows "Stopped", browser tab (back / forward / reload,
  `file:///x` refused), Praise, "remind me now", dev-only Claude tags absent in a build.
- HUD redesign (phase 38) in all 3 themes: chamfer borders, fonts without CSP errors, focus rings, prompt box 5 to 12
  rows with remembered height, Sessions popover (Ctrl+J, Esc returns focus), Ctrl+N and "+", tool readouts, permission
  frame, Home band and cards, boot sequence (not on `--startup` / calm / reduced motion), alert glitch once, idle CPU.
- Plan limits (phase 39): both meters match `/usage` and update after a turn; per-model rows; cached snapshot with
  disabled Refresh when no session is open; API-key mode says "does not apply"; a throwing usage call shows "partial";
  `rejected` strip and composer note. Re-check the unit of `rate_limit_event.utilization`.

- Project list (phase 54): drag a card with the real mouse in manual sort; keep the pointer on the list while git
  activity arrives (cards must not move; only the unit test covers it).

## Appearance and window memory (phase 55)
- Real keyboard: Ctrl+plus / minus / 0 and Ctrl+Shift+0, also with a terminal focused (only sent as synthetic events).
- Drag the scale and text sliders with the mouse; pick an accent in the Windows colour dialog.
- Look through all themes at 75% and 175%, including chat with a real transcript, drawers and popovers (the automated
  sweep covered Home pages, one empty chat and one terminal). At 175% short windows scroll the chat as a whole.
- Packaged run: size, position and maximized state after a restart; unplug the second monitor; quick prompt and pet
  windows are not zoomed. Dev mode may zoom them with the HUD.

## Custom panels and cards (phase 57)
- Real mouse: drag and resize panels on the projects page on the finer grid; drag a card to reorder in the compact list
  (checked over CDP with keys and clicks only).
- By eye: card sizes Small / Large, the compact list with other field orders, and the mascot panel at its smallest size.
- Packaged run: moved panels, card view and presets survive a restart (checked on the built app).

## Mascot and pet size and position (phase 58)
- Real mouse, smallest and largest pet on both monitors: click-through around the figure, grab, drag across the DPI
  border and throw (over CDP: one synthetic hover per size, and drag released without moving).
- By eye: Live2D and drawn styles at the largest sizes (drawn strips are 384 px tall, so a 480 px pet at 125% or more is
  upscaled); the mascot panel at 480 px; bubble at the largest chat text; opacity.
- "Always on top" off with real windows over the pet; unplug the preferred monitor; change pet size while it naps.
- Packaged run: sizes, pet options and roaming area survive a restart (only the public build itself was made).

## Mascot and pet
- Every character x style in the Mascot panel: idle / walk / perch / sleep / dance without a jump.
- Gaze in Shard Illustrated: only the pupils move.
- Pet on 2 monitors with different DPI (hit-test near edges), unplugging a monitor brings it back.
- Real mouse press-and-drag and throw; wake from a nap by moving the mouse; music dance; full-screen app hides the pet.
- Perch boots sit about 15 px above the window edge (measure and fix).
- Zap travel and calm mode: no click blocking at the old or new spot; roaming asks questions without blocking clicks.
- Phase 66: hear all three natural voices in dev and in the packaged build, also with the network off; the mouth timing
  against the audio by eye (HUD and pet), gaps between sentences, "stop" when switching tabs or holding the mic, and the
  Windows fallback voices before the download.
- Voice personality: replace the placeholder voices with ones that fit each character (Nyx: kuudere).
- Before any public release: settle the espeak-ng (GPL-3) question for the speech runtime (see DECISIONS "Voice").
- CPU idle and roaming in Task Manager (never measured).
- Phase 59: with real music, then stopped, the minimized pet strolls with the walk animation and goes back to idle. If it
  keeps dancing, some app still reports a "Playing" media session. Also by eye: tilted hair in the app panels and the
  roaming layer, and grabbing the pet by hair that swings past its body.
- Phase 60: by eye, the test buttons with Shard and Volt and with a strip style; minimize the app while a desktop pet test
  runs (the pet must carry on normally) and check the clips shorter than a second (land, appear, disappear, wake up).
- Phase 62: on the signed-in Mascot page, the break fields (switch, work time, break length) and "Remind me now". With a
  real mouse, the pet's break card buttons through the click-through window, also at the smallest pet size. A reminder
  that comes due by itself (work time 1 min) while the app is minimized.
- Phase 63: real music paused and stopped (Spotify or the Windows player): the dance and notes end within a few seconds.
  A YouTube video by eye in the app and on the pet, also while perched; in-app reaction with the roaming mascot. A full-screen
  video with "stay during full-screen video" off (pet hides) and on (pet stays on top).
- Phase 65: signature effects by eye in motion (strength in idle, the boost after praise, a finished task and a poke), on
  the desktop pet (also facing left, roaming, perched on a window, clicks next to the crystals and halo pass through) and
  in calm mode. In the packaged app, idle CPU about 2-3% and RAM about 250 MB.
- Phase 70: in a real interactive terminal session (and the desktop app) with the hook on: the pet and Tasks show
  "waiting" while the permission dialog is up, the dialog behaves as before, and approving or denying clears it. By eye,
  the "Claude outside the hub" card on the Notifications page, and the packaged app.
- Phase 71, with a real microphone and voice (not yet tried; checks used a fake one playing Windows speech): hold to
  talk with Parakeet, "Hey Shard / Volt / Nyx" (misses and false triggers, with music or video playing, and while a
  reply is spoken), a prompt said right after the phrase reaching the open session, and the pet light by eye. Also the
  packaged app, the Windows fallback before the download, and memory use with the wake word on.
- Phase 64: by eye in motion, happy, worried, sad and think with all three characters (timing, both variants, effect
  places), also on the desktop pet, in a drawn style and facing left; calm mode (still body, no effects, weaker face).
- Phase 67: by eye and by mouse, the three Mascot page designs in all themes: switching, tabs, part labels and their
  lines with each character, calm mode (no scan line), clicking the mascot, keyboard focus, and the packaged app.
  One automated run showed no mascot in 3 screenshots (Anatomy scan, Bento wall at 175%); two later runs did not repeat it.
- Phase 72: by eye and by mouse, head pats with all three characters (in the app, roaming and desktop pet), the pat
  effects at each bond level and in the drawn styles, and the Mascot page bond card in all three designs. Mischief over
  a longer real day: each prank, never while typing or in a full-screen app, two monitors with different scaling, and the
  packaged app.
- Phase 73, by hand: play both games with a real mouse (drag, promotion), how the three chess levels feel, the
  mascot's comments and mood by eye with all three characters, the Games page in all 3 themes in a narrow window, and
  "Play" on the desktop pet's break card with the app minimized or hidden to the tray.
