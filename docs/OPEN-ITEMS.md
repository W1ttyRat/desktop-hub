# Open items

Verified only by code, tests or automation (or not at all); each still needs a by-hand check. Delete a line when done.
"Packaged" means a run of the packaged app.

## Before going public
- API-key mode (a) end to end with a real key, incl. "fresh lines" (direct Haiku call) and its usage entry.
- Packaged build: run the NSIS installer UI.
- Before giving others a build with Cubism Core, meet Live2D's redistribution and publication terms.
- Settle the espeak-ng (GPL-3) question for the speech runtime (see DECISIONS "Voice").

## App
- Chat images: Ctrl+V of a real screenshot, a real drag from Explorer, an animated GIF and a very large photo;
  packaged. (Checked in dev with synthetic paste and drop events on generated PNGs.)
- Chat images over several turns: in one session send several large messages (over 32 MB together) and see that later
  turns still work (how the SDK handles accumulated images is untested). Also dictate with an image attached.
- "Files changed" card in a live session (only unit-tested so far): a turn that edits two files and creates one shows the
  card collapsed with right counts and diffs, "Revert this file" confirms and restores one file, is refused after a hand
  edit, and is disabled while Claude runs; CRLF files come back byte for byte; looks right in all 3 themes.
- Rewind: check by eye that "Rewind to here" appears on hovering a user message and looks right.
- Permission presets in a live session: for each preset try one edit and one command (Lockdown blocks both, also with
  an "always allow" rule; Guarded asks for both; Trusted asks only for the command; Full asks for neither); preset
  chip in the tab, "Custom" after a mode change, Full confirm.
- Tray right-click Quit and Show; native "+ Add folder" picker.
- Global hotkey (Ctrl+Alt+H) pressed with another app focused; hold-to-talk with a real microphone.
- Click each toast (task, briefing, report); see the tray badge dot and tooltip.
- A real Outlook mail makes the mascot react.
- Auto-start in the installed app, then reboot (should start hidden in the tray).
- ntfy to a real phone: paste a topic (Home, Notifications, Phone), "Send test", then a finish / permission alert.
- Git toolbar against a real remote (force push, branch delete).
- Layout editor on the project page and stats panels; Statistics empty state on a fresh profile; event log recording
  during a live session.
- Usage CSV save dialog.
- Saved command terminal stays typeable, stopped reply shows "Stopped", browser tab (back / forward / reload,
  `file:///x` refused), Praise, "remind me now", dev-only Claude tags absent in a build.
- HUD design in all 3 themes: chamfer borders, fonts without CSP errors, focus rings, prompt box 5 to 12 rows with
  remembered height, Sessions popover (Ctrl+J, Esc returns focus), Ctrl+N and "+", tool readouts, permission frame,
  Home band and cards, boot sequence (not on `--startup` / calm / reduced motion), alert glitch once, idle CPU.
- Plan limits: both meters match `/usage` and update after a turn; per-model rows; cached snapshot with disabled
  Refresh when no session is open; API-key mode says "does not apply"; a throwing usage call shows "partial";
  `rejected` strip and composer note. Re-check the unit of `rate_limit_event.utilization`.
- Sessions outside the hub, real interactive terminal session and the desktop app with the hook on: pet and Tasks show
  "waiting" while the permission dialog is up, the dialog behaves as before, approving or denying clears it. By eye the
  "Claude outside the hub" card on the Notifications page; packaged.
- Taskbar signals (waiting overlay and flashing seen in dev with the HUD minimized): green overlay with the moving
  progress bar, red failed overlay, both cleared when quiet, flashing on finish and stopping on focus, the settings
  switch, and the overlay coming back after hide to tray and show. Packaged build too.

## Layout, appearance and projects
- Real mouse: drag every resize bar, incl. tool output and permission-details bars in a real Claude session; native
  drag of rail rows under Appearance. Ctrl+Shift+9 from a real keyboard.
- Project list: drag a card in manual sort; keep the pointer on the list while git activity arrives (cards must not
  move; only the unit test covers it).
- Real keyboard: Ctrl+plus / minus / 0 and Ctrl+Shift+0, also with a terminal focused.
- Drag the scale and text sliders; pick an accent in the Windows colour dialog.
- All themes at 75% and 175%, incl. chat with a real transcript, drawers and popovers. At 175% short windows scroll
  the chat as a whole.
- Packaged: window size, position and maximized state after a restart; unplug the second monitor; quick prompt and pet
  windows are not zoomed (dev may zoom them with the HUD).
- Panels: drag and resize on the projects page on the fine grid; drag a card to reorder in the compact list. By eye
  card sizes Small / Large, compact list with other field orders, mascot panel at its smallest size.
- Packaged: moved panels, card view and presets survive a restart.

## Voice
- Pick and hear all three natural voices in dev and packaged, also with the network off; mouth timing against the audio
  by eye (HUD and pet), gaps between sentences, "stop" when switching tabs or holding the mic, Windows fallback voices
  before the download.
- Real microphone and voice (so far only a fake one playing Windows speech): hold to talk with Parakeet, "Hey Shard /
  Volt / Nyx" (misses and false triggers, with music or video playing and while a reply is spoken), a prompt said right
  after the phrase reaching the open session, pet light by eye. Also packaged, the Windows fallback before the
  download, and memory use with the wake word on.
- Cloud voice (issue 18), not yet run in the app: save a Fish Audio key, switch it on, hear each character's voices
  and the picker, a bad key and no internet falling back to Kokoro / Windows speech, adding a voice by id or link,
  uploading a recording (private Fish voice), removing a voice that was chosen, mouth following the audio, stop while
  speaking. The free model's speed and limits are unchecked.

## Mascot and pet
- Every character x style in the Mascot panel: idle / walk / perch / sleep / dance without a jump.
- Gaze in Shard Illustrated: only the pupils move.
- Real mouse press-and-drag and throw; wake from a nap by moving the mouse; music dance; full-screen app hides the pet.
- Smallest and largest pet on both monitors (different DPI): click-through around the figure, hit-test near edges,
  grab, drag across the DPI border and throw. Unplugging a monitor brings the pet back.
- By eye: Live2D and drawn styles at the largest sizes (drawn strips are 384 px tall, so a 480 px pet at 125% or more is
  upscaled); the mascot panel at 480 px; bubble at the largest chat text; opacity.
- "Always on top" off with real windows over the pet; unplug the preferred monitor; change pet size while it naps.
- Packaged: sizes, pet options and roaming area survive a restart.
- Zap travel and calm mode: no click blocking at the old or new spot; roaming asks questions without blocking clicks.
- CPU idle and roaming in Task Manager (never measured).
- Real music, then stopped: the minimized pet strolls with the walk animation and goes back to idle. If it keeps
  dancing, some app still reports a "Playing" media session. By eye: tilted hair in the app panels and roaming layer,
  grabbing the pet by hair that swings past its body.
- Real music paused and stopped (Spotify or the Windows player): dance and notes end within a few seconds. A YouTube
  video by eye in the app and on the pet, also perched; in-app reaction with the roaming mascot. Full-screen video with
  "stay during full-screen video" off (pet hides) and on (pet stays on top).
- Animation test buttons with Shard, Volt and a strip style; minimize the app while a desktop pet test runs (the pet
  must carry on normally); check clips shorter than a second (land, appear, disappear, wake up).
- Break timer, signed in: the Mascot page fields (switch, work time, break length) and "Remind me now". Real mouse on
  the pet's break card buttons through the click-through window, also at the smallest size. A reminder that comes due
  by itself (work time 1 min) while the app is minimized.
- Moods by eye in motion (happy, worried, sad, think; all characters): timing, both variants, effect places, also on
  the desktop pet, in a drawn style and facing left; calm mode (still body, no effects, weaker face).
- Signature effects by eye in motion (idle strength, boost after praise, finished task and poke), on the desktop pet
  (facing left, roaming, perched; clicks next to crystals and halo pass through) and in calm mode. Packaged idle CPU
  about 2-3% and RAM about 250 MB.
- Three Mascot page designs in all themes, by eye and mouse: switching, tabs, part labels and lines per character, calm
  mode (no scan line), clicking the mascot, keyboard focus, packaged. One automated run showed no mascot in 3
  screenshots (Anatomy scan, Bento wall at 175%); two later runs did not repeat it.
- Bond: head pats with all characters (app, roaming, pet), pat effects per bond level and in drawn styles, bond card in
  all three designs.
- Mischief over a longer real day: each prank, never while typing or in a full-screen app, two monitors with different
  scaling, packaged.
- Mini-games with a real mouse (drag, promotion): both games, the feel of the three chess levels, the mascot's comments
  and mood with all characters, the Games page in all 3 themes in a narrow window, and "Play" on the pet's break card
  with the app minimized or in the tray.

## Live2D (all: Shard, Volt and Nyx unless named)
- Volt hand check, signed in, style `live2d`:
  - Gaze: head and irises follow the cursor on all four sides, also facing left; no gaps or lash specks, also at the
    limits (17 / 14 degrees).
  - Drag springs: hair and coat lag, then settle; nothing sticks at a limit. Angle Z and drags uncover no jagged hair
    behind the sleeves.
  - Click reacts and restores the HUD; press-and-drag moves her; clicks on empty pixels pass through.
  - Perch / sleep switching (perch on a window edge, wake, nap): no blank frame, wrong size or jump of feet / seat.
  - Fix failures (one commit each) or log known limits; re-check Shard if shared code changed.
- Nyx standing, by eye in the Mascot panel, roaming layer and pet window: gaze, talk, moods, sleep, drag springs, spoken
  mouth, no texture faults at the turn limits, switching and fallback, pet hit-test and click-through beside her body.
- Walk and run in the roaming layer and pet stroll, both facings: faces the way it moves, legs alternate, no holes at
  hips, skirt or boot tops, no size jump or visible jump on the model swap, feet do not slide badly (calculated only).
  Idle, gaze, blink and hit-test unchanged.
- Perch on a real window edge: seat on the edge, nothing clipped, rides along, falls when the window closes; gaze,
  blink, talk, music and hit-test work seated. To test, move the window well down: the pet needs 0.8 x its height of
  free screen above the edge. (Nyx's seat position was checked by window position only.)
- Nap, lie down, sleep and wake with real system idle, pet window and roaming layer (which only uses the standing
  `sleep` pose): no strip, clipping or jump; motion by eye; zap while lying; hit-test on lying Volt.
- Packaged: walk, perch, sleep and lying for all three.
- Perch boots sit about 15 px above the window edge (measure and fix).

## Character packs
- By hand: the native export and import dialogs (zip and folder), drag and drop onto the card, Remove.
- Packaged: export a built-in character (reads `resources/` from inside the app archive) and import it.
- With a pack chosen: spoken replies, its wake phrase and a fresh speech line in its persona.

## Live2D faults and decisions
- Nyx: faint grey rim along the crown when the head turns far or droops (smeared fill under the front hair; fix in
  `split_nyx.py` and re-import).
- Shard: the long hair lock changes sides between the standing and walking model (front vs mirrored 3/4 view). Decide
  whether that is acceptable.

## First-run setup (issue 11)
- Not checked in the running app: fresh user data folder, full flow and skip-all end on a working HUD, all 3 themes,
  and "Run setup again" in Home > Link status. Unit tests cover only the step and upgrade logic.

## Animated mascot replies (issue 12)
- Checked in the running dev app (scratch profile, over CDP): the Home bubble reveals word by word with motion allowed,
  and shows the text at once with reduced motion.
- Not checked: a spoken reply in the bubble (needs a voice engine; pace is a fixed ~150 wpm estimate, snapped to the
  full text when speech ends, as the synth gives no word timings) and the mouth following the voice on every
  character (the mouth already comes from the audio envelope / visemes).
- The pet window has no speech bubble, so the reveal only shows on the HUD (Home, Mascot page).

## Mascot frame pacing and blinking (#43)
- Not checked in the running app: the felt evenness of the pet at 75 and 144 Hz, and blink frequency by eye (covered by
  unit tests only).
- CPU measured at 60 Hz (HUD mascot, whole app): about 34% of a core at 60 fps vs 23% at 30. GPU and the pet window itself not measured. 30 fps is the default; the Look card toggle "Smoother movement (60 fps)" switches the pet and roaming mascot to 60. Not checked by hand: the toggle itself and the roaming and desktop pet at 60 (the scratch profile stops at the login screen).
- The dev-only recorder is `ParamRecorder` (`src/shared/mascot/paramRecorder.ts`), used by the smoothness test; it is
  not hooked into the running player. The test limits are the current baseline (AngleY, AngleZ, Step and LegSwing jump
  a lot at pose changes); later smoothness issues should lower them.

## Mascot smoothing (#44)
- Done in `Live2dMotion` (tested with the recorder): eased mouth with viseme form, damped eye/head/body look springs, hair springs with fixed substeps and soft limit, walk/sit/music weights fading over about 0.2 s.
- Not done, left in #44: continuous loudness in `neuralSpeech.ts` (check overlap with #12), renderer cross-fades and delayed model swap on walk stop, eased blink (waits for the deforming eyelid rig).
- Not checked by eye in the running app: the look of the new timings for Shard, Volt and Nyx (values are starting points).

## Livelier idle (#45)
- Done: `src/shared/mascot/micro.ts` (smooth noise, uneven breathing, weighted micro-gesture scheduler with cooldowns and no immediate repeat, reactions for poke x3, wake, landing, drag release), wired in `Live2dMotion`; third variant per mood for done and failed. Calm mode skips gestures and reactions.
- Checked in the running dev app (scratch profile, over CDP): Shard, Volt and Nyx render, idle and react to a poke, no console errors.
- Not checked: individual gestures by eye over a few minutes, wake, landing and drag release (inferred from window movement, not the pet's own events), calm mode, and the user's approval of each character idling.
- Not done: variants for the strip (non-Live2D) styles.

## Clickable questions (#56)
- Done: `AskUserQuestion` shows a card (`QuestionPanel`) with options, multi-select, own answer, steps, Submit and Skip, Markdown previews, keyboard (1-4, arrows, Space, Enter, Esc); `ExitPlanMode` shows the plan with Approve and Keep planning. Answers go back as `updatedInput.answers`; the tool is never always-allowed. Covered by unit tests only.
- Not checked in a real session: single choice, multi-select, own answer and skip reaching Claude; previews beside the focused option; the answered summary in the transcript (it parses the tool result text for `"question"="answer"` pairs, format inferred, not seen live); tab dot and notification wording; a half-filled answer surviving a tab switch.
- Not done: answering from the desktop pet (out of scope).

## Volt re-rig (#48)
- Done: painted thinking arm and face rig fixes exported to `resources/live2d/volt/`. Checked in the running dev app (scratch profile, over CDP): Volt, Volt walk and Volt sit load; thinking, happy, talking, walk and sit on an edge show; brows fine, no blush at rest.
- Not checked: console errors, the desktop pet window, parameter limits, mouth open and close while talking (the mouth is faint and the lips may not follow), half blink and blink timing, sleepy, surprised and the other new expressions, the user's approval.
- Arm rig done and shipped (`volt.moc3` is identical to the g12 export of `volt3_v7_g9.cmo3`): `ParamArmLA/LB/RA/RB`, `ParamHandL/R`, `ParamHandPoseL/R` checked in Cubism Editor at wave, point, stretch, cheer, hand poses 0 to 3 and at both limits, both sides. Not checked in the running app (a forced-parameter test there did not move the arms, cause unknown, probably the test), and no code drives the arm parameters yet (#49).
- Re-exported from `volt3_v7_g14.cmo3` (SDK 4.0, moc3 v3, audit run: 37 parameters, over the FREE cap of 30, so PRO only): blush opacity is keyed on `ParamCheek` (0 off, 1 on) and `ParamBrowLAngle`/`ParamBrowRAngle` tilt the brows (about 12 degrees, +1 inner end down, -1 inner end up). New `texture_00.png` ships with it (new atlas). Checked only in the Editor by eye; not loaded in the running app, brows_R +1 not seen, no combos with BrowY or Angle X.
- Physics (`volt3_v7_g15.cmo3`): `resources/live2d/volt/volt.physics3.json` has HairSide (triple pendulum, output `ParamHairSide`), HairFront (single, `ParamHairFront`) and HairBack (double, `ParamHairBack`, also the coat); inputs AngleX/Z and BodyAngleX/Z. The moc3 is unchanged. Not loaded anywhere yet: `loadModel` needs to add it to the model3 and `live2d.ts` must stop writing the three hair params (it overwrites the physics output). Ribbons and the coat have no output parameter of their own, so no separate chain; presets untuned, not viewed moving.
- Arm -1 keys (in-app report: -1 looks like rest): checked in the Editor on g15, both sides, keys exist and move: shoulder L -11.8 / R +11.7 degrees, elbow R -20 at -1 (0 at rest). The hanging-arm change is small (hand moves toward the body), so it is subtle, not missing; nothing changed in the moc3. If the app still shows no change at -1, the cause is outside the rig (clamped value or the code writing 0).
- Walk ghosting: `leg_far` had draw order 500, tied with leg_near, torso and others, with no opacity keys. Set to 300 in `volt_walk_g1.cmo3`, re-exported to `resources/live2d/volt-walk/volt-walk.moc3` (SDK 4.0, audit ok, 29 of 30 parameters). Looked solid at Walk -1, 0.5, 1 in the Editor; not checked in the app. Intermediate walk keys and extended interpolation are not done.
- Walk keys: the code drives `ParamWalk = sin(stride)` and `ParamStep = cos(stride)`, so the legs trace a circle in that 2D space; hip rotation is keyed on Walk (-1, 0, 1) and the lift on Step. Checked in the Editor at (Walk, Step) = (+-0.7, 0.7), (+-1, 0), (0, +-1): legs swing and lift with no tearing, so no extra keys were added (nothing changed). Not checked: extended interpolation on the hips, the sit model, the app.
- Code gap: `live2d.ts` writes none of `ParamCheek`, `ParamBrowLAngle`/`RAngle`, `ParamBrowLForm`/`RForm`, `ParamEyeLSmile`/`RSmile` (grep), so the blush and brow tilt keyed in g14 never show until a mood or expression drives them. Brow Form, eye smile and tears are not keyed (no art, no driver); stop here unless the code adds drivers.
- Deforming eyelid (`volt3_v7_g16.cmo3`, SDK 4.0 re-export, audit ok, 37 parameters = PRO only): `Eye L Warp` is keyed on `ParamEyeROpen` and `Eye R Warp` on `ParamEyeLOpen` (crossed: the `_R` layers and the viewer-right eye sit under `Eye L Warp` and follow `ParamEyeROpen`). Each eye warp squashes vertically about the eye centre, to 0.85 at 0.5 and 0.7 at 0, on top of the existing opacity fade. Checked in the Editor at 0, 0.5 and 1 for both eyes (wink, half lid, open); not in the app, not with Angle X or Eyeball X at the extremes. The squash is uniform, so the lid line does not curve; no separate edit-form curve.
- Sit model: `volt-sit.moc3` is already v3 (SDK 4.0, audit ok) and identical to the export of the current `volt_sit.cmo3`, so no re-export. Brow Form not done.
- Walk back boot still semi-transparent in the app (5 walk, 4 run frames): not reproducible in the Editor, nothing changed in `volt-walk.moc3`. Checked in `volt_walk_g1.cmo3`: `leg_far`, `leg_near` and the leg warps have no opacity keys (100), multiply FFFFFF, screen 000000, Normal / Over; draw order far 300 < near 500; hiding `leg_far` removes only the far leg, which is opaque and solid behind the near one at Walk -1 / Step 0.7 and the other frames tried; in `texture_00.png` both leg regions are opaque inside (partial alpha only on edges, about 4000 px per leg). So the rig is not the cause. Suspects left are in the app: renderer alpha or premultiply handling, mipmap or smoothing at the small pet size, or window compositing. Needs a look at an in-app frame (screenshot of a bad frame and its parameter values).
- Mouth (g19): Mouth Warp scaled to about 78 percent and centred; mouth_cover_upper Open=1 key raised so the open mouth shows its top outline and teeth (the flat top is the source art's D shape). Checked Open 0/0.5/1 in the Editor, not Angle X +-30 or Form -1/1 after the raise. Mouth Warp Angle X +-30 keys shifted 14 px toward the turn's opposite side so the mouth swings with the nose, not more; judge in the app with the head turned.
- Thinking arm outline: drawn into the atlas by scripts/clean-volt-texture.py (dark rim along the alpha edge, not idempotent: run once per fresh export). Skin colour unchanged; judge in the app.
- Found already working in g9 and left alone: eyelid open, half and closed states (opacity keyed, no shape deform), mouth open and form, Angle X to 30 (checked in the Editor, extremes not inspected).
- Not done: body lean, twist and weight shift, extended interpolation and walk keys, the walk and sit models were not re-exported, trial ends in about 39 days from 2026-12-06.
- g20 (`volt3_v7_g20.cmo3`, exported to `resources/live2d/volt/`, audit ok, 40 parameters, texture unchanged): blink curve (eye warp handles on the closed and half keys), brow Form (`BrowL/R Form Warp`, brow meshes now 6 vertices), eye smile (closed: the open lash squashed into a flat arch; open: lower lid raised by `EyeSmile L/R Warp`), new `ParamTear` 0..1, new `ParamRibbon` and `ParamCoat` -1..1 with physics chains. Checked by eye in the Editor only; not in the app, no combos with Angle X/Y or Eyeball, ribbon and coat chains never seen moving.
- Weak spots in g20: the smile arch is shallow (coarse lash meshes), the curve effects are a few pixels at pet size.
- Moods now drive `ParamTear` (sad), `ParamBrowLForm`/`RForm` and `ParamEyeLSmile`/`RSmile` (`mood.ts`), Volt only. Dev app Test lab: tears show on sad; eye smile and brow bend are too subtle to confirm there.
- Walk ghosting, cause not found: Cubism Core 5.1.0 over a full stride gives no drawable of `volt-walk.moc3` a partial opacity, render order is far leg < tails < near leg, no masks, and the atlas legs are solid. Look in the app renderer next.
- Seen in the app loader (model height 1800 px, not the pet window): tears and closed smile work, ribbon and coat respond; blink curve is only about 2 px, brow Form -1 and +1 look alike, open-eye smile is very subtle.
- Skirt hole behind the coat swing: painted into the atlas by scripts/clean-volt-texture.py; 0 transparent pixels with coat physics. A dark patch of the old skirt art may peek out at coat +1.
- Volt motion (#49): arms, blush, brow tilt and lean are driven by moods (`mood.ts`) and poses (`live2dPose.ts`), Volt only (`arms` rig flag). Checked in the dev app on a scratch profile: happy, worried, sad, wave, surprised, dance, sleep Zzz, lie down, arrive (mid-beam). Not checked: body lean direction and size on sad and worried, stretch, getting up from lying, the desktop pet window, leave (invisible after 0.5 s by design), calm mode by eye.
- Volt arms: the model bends no arms or hands. The `illustrated-volt` strips were tried for wave, happy, surprised and dance and rejected (style mismatch); gestures need new painted arm art.
- Volt painted wave arms (`volt3_v7_g24.cmo3`, arms scaled to 0.30 (hands 0.77) in `split_volt_v3.py`, `ParamArmWaveL/R`, forearm swing on `ParamHandL/R`): wave uses the screen-right arm, happy cheer both. Checked in the Editor and through the app loader and motion code on a scratch profile. Not checked: the desktop pet window and HUD mascot by eye, calm mode by eye. The user approved the look from renders. The 0.1 s crossfade shows both arms ghosted; leave, arrive and dance still use no arms.
- Expressions (#49): seen on Volt Live2D in the Mascot preview, sleepy also on the desktop pet. They are subtle at
  mascot size: shy, annoyed and sleepy read mostly as half-closed eyes (blush, pout and brow tilt barely show).
  Unchecked: their events (head pat, third quick poke, finished turn, praise, break offer), the drowsy idle gesture,
  calm mode, HUD roaming mascot, hair,
  ribbon and coat motion on look, walk and drag.
- Volt point and stretch arms (#49, `volt3_v7_g28.cmo3`): seen in the Mascot preview. Point
  also plays when the pet walks to the Git panel. Unchecked: that event, the desktop pet, the HUD mascot, the stretch on
  waking.
