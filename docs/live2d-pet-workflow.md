# Live2D pet workflow

Flat anime sheet -> layered Cubism model -> hub. Done with computer control plus Python split
scripts; no Krita or Cubism MCP server.

## Pipeline
```
art-src/ai/<sheet>.jpg (flat key background)
  -> scripts/art/split_*.py              (key, split into layers, fill hidden parts)
  -> .ora (layers + groups) -> Krita Save As .psd (converter only)
  -> Cubism: PSD -> meshes, deformers, parameters, .cmo3
  -> Export For Runtime, moc3 SDK 4.0 -> resources/live2d/<model>/
```
Current method: Shard's standing steps (`split_shard.py`) and Nyx. Volt: `split_volt_v3.py` (painted hidden areas, see
"Volt v3" below), rig `volt3_v7_g28.cmo3`; `volt2.cmo3` is the older v2 rig. `split_volt.py`, `volt_front_v5.cmo3` and `shard_front.cmo3` are superseded.

## Local-only files (back them up)
`art-src/` is local only (gitignored), so the split scripts in `scripts/art/` can't run from a fresh clone. Run them from
the repo root: they read `art-src/ai/` and write to `art-src/<name>-layers/`.
- Inputs in `art-src/ai/`: `shard-sheet-v2.jpg` (`split_shard.py`, `split_shard_walk.py`), `ai-perch.jpg`
  (`split_shard_sit.py`), `volt-sheet-d.jpg` (`split_volt.py`, `split_volt_v2.py`, `split_volt_walk.py`),
  `volt-ai-perch.jpg` (`split_volt_sit.py`), `nyx-sheet-live2d.jpg` (`split_nyx.py`), `nyx-sheet.jpg`
  (`split_nyx_walk.py`), `nyx-ai-perch-live2d.jpg` (`split_nyx_sit.py`).
- Cubism projects (hand rigging, can't be recreated): `shard-layers/shard_front0.cmo3`, `shard_walk.cmo3`,
  `shard_sit.cmo3`; `volt-layers/volt3_v7_g28.cmo3` (latest `g` number wins), `volt_walk.cmo3`, `volt_sit.cmo3`; `nyx-layers/nyx_front.cmo3`,
  `nyx_walk.cmo3`, `nyx_sit.cmo3`. Their `.psd` files sit next to them.

## Tools and computer control
- `request_access`: `"Krita (x64)"`, `"Live2D Cubism Editor 5.3"`, plus `java.exe`
  (`c:\program files\live2d cubism 5.3\app\jre\bin\java.exe`) or screenshots show Cubism masked.
- `open_application` often doesn't focus: click the taskbar icon or window title. Keys are refused while Claude's window
  has focus. A locked screen or a `shellhost.exe` window blocks control.
- Shell for everything non-GUI. `ctrl+o` -> type path -> Enter works in both apps.
- Don't reopen Cubism with computer control while it runs (starts a second copy). It opens Explorer after each export:
  close it before sending keys. Krita's command-line export hangs while Krita is open: use the window.
- Cubism FREE: max 2 parameters per object, 1 texture (2048x2048), 30 parameters, 100 meshes, 50 deformers. Shard used
  28 meshes, 25 deformers, 27 parameters. Choose "Start as FREE version".

## 1. Sheet
- Art: 2000+ px tall figure, flat background, calm front pose, no glow or glitch on the outline, arms clear of the
  coat; ideally separate images with the same framing (bald head / full face, hair pieces, body without arms, closed
  eyes, open mouth, 3/4 head). Gemini often refused or failed these extras. Prompts: `mascot-ai-prompts.md`.
- Re-measure the crop box and every region for a new character; never reuse another's numbers. Shard: polygons, read
  off 2x crops (`K = 2`), glitch bars replaced by mirrored pixels (symmetric art). Volt: colour regions in a
  2000-px-wide preview frame (`S = width/2000`).
- Magenta key: `m = min(R,B) - G`, alpha = `1 - clip((m-70)/110, 0, 1)`, binary opening for speckle, strip a 2 px fringe.
  Nyx uses a green key.

## 2. Split script
- Masks applied in priority order with `take(name, mask)` (first layer wins). Check with `_diag.png`.
- Layer names (keep them): `hair_back, hair_tail_L/R, boots, socks, legs, neck, skirt, jacket, shirt_tie, hands,
  arm_L/R, face, mouth, mouth_open, eyewhite_L/R, iris_L/R, lash_L/R, brows_L/R, hair_front, ribbons_L/R, misc`.
  Blink uses drawn `lid_L/R` layers (skin patch + lash curve).
- Fill hidden parts (`smear()` = nearest colour + blur): face under bangs and eye holes, neck behind collar, legs under
  skirt, hair_back (blob, 0.75x hair colour). Eyes: lash = dark, iris = saturated, eyewhite = pale near iris + hull.
  `mouth_open` is a drawn ellipse. Split sleeves along a seam and fill the jacket under them. Dilate structural layers
  3 px into real neighbours to avoid seams. A light line at jacket / skirt: extend the skirt under the jacket.
- `.ora`: `mimetype` first and uncompressed, `stack.xml`, full-canvas `data/<layer>.png`, `mergedimage.png`, thumbnail.
  Part groups (PSD groups): `P_Face, P_EyeL, P_EyeR, P_BrowL, P_BrowR, P_Mouth`. Cubism "L" is the character's left
  (image right), so `*_R` layers go in `P_EyeL` / `P_BrowL`.
- Before importing, composite over a coloured background, with and without front layers.

## Volt v3 (painted hidden areas, issue 47)
`scripts/art/split_volt_v3.py` runs the segmentation of `split_volt_v2.py` unchanged (so the identity is the current Volt)
and replaces the smeared fills with Gemini art in `art-src/ai/volt47/` (green background, 2816x1536). Output:
`volt-layers/volt3.ora`, `volt3_v2.psd` (new name per iteration) (`krita.com --export --export-filename x.psd x.ora` works when Krita is closed),
`volt3_check.png` (full | without front layers | back layers only) and `volt3_check_states.png` (open, half, closed
eyes, mouth open), `volt3_check_arms.png` (rest, arms out, forearms out, arms in: what sleeve overlaps uncover) and
`volt3_check_legs.png` (legs with skirt, jacket, arms hidden). Validate with `art-src/see-through/.venv/Scripts/python.exe -I scripts/art/check_psd.py <psd>`.
- Alignment: each piece is warped to the sheet by an affine fit of hand-measured landmarks (full-iris centres, chin
  tip, mouth centre; `SHEET`, `GFACE`, `GOPEN`, `GLID` in the script, read off 4-6x crops with a pixel grid). Re-measure
  for any new generation. `lids.jpg` has three faces: dx 882 (half) and 1785 (closed) from the first.
- Key: `G - max(R,B)` alpha, despill, 2 px edge colours borrowed from inside (no green halo). Gen colours are matched
  to the sheet per channel (mean/std) over the visible pixels.
- New layers: `face` is skin only (sheet pixels where visible, flat skin shaped by the gen forehead elsewhere);
  `eyewhite_*` and `iris_*` are complete (gen iris with highlights inpainted); `hair_back` is the gen rear dome; `neck`
  runs up under the chin; `mouth_inside` (oversized, from `face_open.jpg`), `mouth_cover_upper/lower` (skin copies of
  the face layer over it), `mouth_lip_upper` (sheet line), `mouth_lip_lower` (gen tint); eyes per side: `lash_open_*`
  (sheet), `lash_half_*`, `lash_closed_*` (gen strokes), `lid_half_*`, `lid_closed_*` (skin patches). All lid and lash
  states are visible in the file: the rig fades them by EyeOpen. Arms: `upper_arm_*`, `forearm_*` (cut at the elbow
  line, 26 px overlap, and at the cuff edge), `hand_*` (gen open hand rotated onto the wrist, wrist carried under the
  cuff).
- Extra hand poses: `hand_fist_*`, `hand_relaxed_*`, `hand_point_*` from `hands3.jpg` (three arms stacked, each cut at
  the first skin column, wrist carried left under the cuff, scale 0.2, mirrored for R). Off in the composites; the rig
  swaps them for `hand_*`. Check: `volt3_check_hands.png`.
- Strands: `hair_tail_*_top` / `_end` (two segments, 18 px overlap) and `hair_front_a/b/c` (three locks, 10 px overlap).
- Expressions: `blush_*` (soft cheek patches) and `tear_*` (drop under the lower lid) are drawn in the script, not
  generated; wide mouth uses the oversized `mouth_inside`. Check: `volt3_check_expr.png`.
- PSD: `scripts/art/export_psd.py in.ora out.psd` (psd-tools venv) writes 8-bit RGB, groups kept, no masks, faint
  alpha under 6% dropped and fringe colours pulled from the solid edge. Krita is not needed. Validate with `check_psd.py`.
- Walk and sit: `tail_a/b` (walk) and `tail_L/R` (sit) one layer per pigtail, `forearm_*` (elbow cut, 20 px overlap, jacket
  fill under it) and `hand_*` (cut at the cuff edge, wrist 12 px under the cuff) split off the torso. Cut lines read
  off gridded crops; fills are flat jacket and skin smears, not Gemini art (a 3/4 repaint would need new renders and
  landmarks). Upper arms stay with the torso. PSDs: `volt_walk_v4.psd`, `volt_sit_v4.psd` via `export_psd.py`.
- Volt v3 legs: thighs under the skirt hem come from `legs_full.jpg` (front figure; see `docs/mascot-ai-prompts.md`), fitted per
  leg by sock top, boot sole and knee width, keyed by distance from the muted green (the G-max(R,B) key fails on it), light
  skin pixels only (no outline), colours matched to the sheet. The jacket under the sleeves uses plain brown cloth
  from `jacket_noarms.jpg` (fit by height and hem width, white lining, trim and straps excluded; the gen design differs from the sheet, so it only supplies tone), blended 70/30 with the flat fill.

## 3. Krita
Open `.ora`, Save As `.psd` (ctrl+shift+s). New name per iteration so an import never overwrites an open file.

## 4. Cubism, standing model
(Coordinates in old notes assume a maximised 1389x868 frame.)
1. `ctrl+o` the PSD -> "Create new model from PSD file". Select all, ArtMesh, Automatic mesh generation, outside
   interval 40 (Volt 35, margin 8; Nyx 40 / 60 inside, margins 10), confirm.
2. Auto Generation of Deformer: expand the tree and fix wrong parents there (Remove ArtMesh, select the right deformer,
   Add to deformer hierarchy). Face parts must end up under Face Rotation (else the face stays still while hair moves);
   hands and both arms under Breath (else they lag or double). Nyx: sleeves under Breath, halo and all hair out of Face
   Warp to Face Rotation. Later reparenting: check each Deformer field in the Inspector; ctrl+z undo isn't obvious.
3. Skip "Generate Face Deformer"; "Generate Face Motion" finds the warps. Levels (default 10 is too weak): Angle X face
   14 / eye 18 / mouth 18, Angle Y 12 / 15 / 15; Volt's first rig used the max 25.
4. Hair: a `Hair Warp` over the hair (or front hair and side locks), keyed on Angle X/Y (box-select grid, drag one
   purple point), then Modeling > Parameter > Synthesize corners (ctrl+4). Volt warps: Hair, Tail (Hair Side), Lock
   (Hair Front).
5. Blink: lid layers under the Eye warps, opacity 100 at EyeOpen 0 and 0 at 1; lash, iris, eyewhite fade to 0. (Key
   meshes, not eye warps: FREE already uses their 2 parameters.) New layers after re-import land in a
   `<psd> (Correspo...)` part: mesh them, set Deformer, then in the texture atlas double-click and Automatic layout.
6. Irises: Clipping ID to the eye whites; ctrl+d on a selected iris gives its Eyeball warp, keyed on Eyeball X/Y.
7. Breath: 2 keys, lift the top edge a little. Body Z: 3 keys, move the top grid row (box-select, drag one point).
   Mouth Open: `mouth_open` under Mouth Warp, draw order 600, opacity 0 at 0 and 100 at 1.
   Mouth Form +1 = smile (flip the mouth vertically with the box handle). Brow L/R Y on the Eyebrow Position warps.
8. Also key Angle Z (Face Rotation), arms on Breath, Hair Move Front / Side (hair), Hair Move Back (coat tails; Nyx
   sleeves). Lids, mouth, brows (arrow keys) and hair can be keyed on meshes.
- Re-import with "Replace [old .psd]" keeps rig and keys (Yes to deleting the unused image). Re-meshing a keyed mesh
  keeps keys and opacity. Force a re-mesh by changing an interval and back, then Automatic layout in the atlas.
- Limits of front-view rigs: the head outline can't turn; hidden areas are smears (repaint in Krita for quality).
- Turn limits: Volt Angle X/Y capped at 17 / 14 (lash specks beyond); keep Angle Z small (tails uncover jagged hair at
  8 degrees).

## 5. Export
- Before the first export: Texture Atlas > Edit, new 2048x2048, Automatic layout.
- File > Export For Runtime > moc3, **Export Version = SDK 4.0 / Cubism4.0**. The 5.3 default writes moc3 v6, which our
  Core 5.1.0 rejects ("Core unsupport later than moc3 ver 5"). Confirm overwrite prompts.
- Hub: copy `<name>.moc3` and `<name>.2048/texture_00.png` to `resources/live2d/<model>/` (walk and sit use hyphens,
  e.g. `shard-walk.moc3`).
- Volt standing only: then run `python scripts/clean-volt-texture.py` on `resources/live2d/volt/texture_00.png` (boxes
  are in atlas px; check them if the layout changed). Never on walk / sit or Nyx atlases.

## Walking model (second, 3/4, mirrored to face right)
- `split_<name>_walk.py` -> `<name>_walk.ora` -> `.psd` -> `<name>_walk.cmo3`. About seven layers; mesh 40 outside / 60
  inside, margins 10; no auto deformers. Near and far leg (boot / sandal in the leg layer), thighs filled under.
  Tails / pigtails are their own bottom layer under Head Tilt.
- Before rigging, compare figure width left and right of the feet (share of height) with the standing model: too wide
  and `placeFigure` shrinks it, so it jumps in size on the first step.
- Per leg: warp "Leg Step", then a rotation "Hip" as parent. It appears in the wrong place: set the warp's Deformer to
  Root, drag the rotation to the hip, set the Deformer back. The status bar shows PSD pixels.
- `ParamWalk` -1/0/1: positive angle is clockwise; +1 = far leg -16, near +16; -1 opposite.
- `ParamStep` -1/0/1: box-select the two lower bezier rows, Up 12 times (far leg at +1, near at -1). Arrows move the
  whole selection; dragging a green point moves only it.
- Head rotation at the neck (Angle Z +-30 -> +-15 degrees; Nyx +-6), Breath warp over head and torso, lids as above.
- Head Tilt: create with one lid selected, set it back to Root, drag the pivot to the neck, then set the Deformer of
  head, lids and tails (Nyx also halo) together.
- Leg masks: everything below a hand-traced hem, then give the hem outline back to the torso (else a loose line).

| PSD pixels | far hip | near hip | neck pivot |
| --- | --- | --- | --- |
| Shard | 375,945 | 280,945 | - |
| Volt | 444,838 | 324,834 | 390,365 |
| Nyx | 669,892 | 562,892 | 602,488 |

- Testing: turn "nap when I'm away" off (restore after); the Mascot panel preview copies the walk large.

## Seated model
- `split_<name>_sit.py` -> `<name>_sit.ora` -> `.psd` (Volt `volt_sit_v2.psd`) -> `<name>_sit.cmo3`. Mesh 40 / 60,
  margins 10 (Volt 35 / 55, 9). Layers: tails, two legs, skirt (own layer in front of legs), torso, head, mouth, two
  lids (Nyx also halo). The script may foreshorten legs: after shorter art, re-mesh and Automatic layout.
- Paint the drawn ledge in the key colour before keying. Glitch bars on outlines: rebuild rows along the edge slope;
  inpainting every mint pixel also smears the glow rim.
- Deformers by hand: Breath (torso, Head Tilt) > Head Tilt (tails, Head Turn; Nyx halo) > Head Turn (head, mouth, lids);
  one Leg Swing warp per leg. Head Tilt +-6 degrees at Angle Z +-30 (Nyx pivot 799,775).
- Head Turn (Angle X/Y): move only the middle column, ctrl+4. Nyx: centre point and handles, 9 arrow presses X, 7 Y.
- `ParamLegSwing` -1/0/1: box-select the two lower rows, arrows, then the bottom row again. Nyx: only the outer leg moves
  (image right at +1, left at -1), 12 presses each, none at 0.

## Improving a mascot's motion
Code first, then rig, then art. Only Volt has the `arms` rig flag today.

| Change | Where | Who it affects |
| --- | --- | --- |
| Mood head, eyes, brows, mouth, body, hop, effects | `shared/mascot/mood.ts` | every character |
| Sleep Zzz | `zzzFx` in `mood.ts` | every character |
| Pose motion, fade, sparkles (wave, dance, arrive...) | `shared/mascot/live2dPose.ts` | `arms` rigs |
| Blush, brow tilt and form, eye smile, tears, lean, painted wave arms | `armParams` in `shared/mascot/live2d.ts` | `arms` rigs |

| Shy, annoyed, proud, sleepy faces | `shared/mascot/expression.ts`; when they show: `director.ts`, `activityLayer.ts` | every Live2D character (parts it has) |

Which layer writes each parameter (all through `Live2dMotion` in `live2d.ts`; layers add up, then `RANGES` clamps):

| Parameters | Written by |
| --- | --- |
| `ParamAngle*`, `ParamEyeBall*`, `ParamBodyAngleZ` | look springs and noise, plus mood, pose, expression and idle gesture offsets; walk sway; seated beat |
| `ParamBodyAngleX` / `Y` | walk twist / lean (`lean`, `arms` rigs) |
| `ParamEyeLOpen` / `ROpen` | blink, sleep and `shut`; `lid` lowers them (`deform` rigs) |
| `ParamMouthOpenY`, `ParamMouthForm` | speech, poke, mood; `form` offset (`deform` rigs) |
| `ParamBrow*Y` | mood, expression, noise and look |
| `ParamCheek`, `ParamBrow*Angle`, `ParamBrow*Form`, `ParamEye*Smile`, `ParamTear` | mood, pose and expression (`arms` rigs) |
| `ParamArmWaveL` / `R`, `ParamHandL` / `R`, `ParamArmThinkL`, `ParamArmPointL`, `ParamArmStretch` | wave and cheer; thinking state; point and stretch poses |
| `ParamWalk`, `ParamStep`, `ParamLegSwing` | walk and seated clips |
| `ParamHair*`, `ParamBreath` | springs and breathing; the model's physics owns side and back hair when `physicsHair` |

Calm mode (not Windows reduced motion, see DECISIONS) keeps only the still parts of an expression and plays no idle gestures.

Giving Shard or Nyx what Volt has:
1. `python scripts/art/audit_moc3.py <moc3>`: which parameters the model already has, and room under the caps.
2. Rig the missing ones, with Volt's ids (list: `RANGES` in `live2d.ts`).
3. Set `arms: true` on its rig in `BUILTIN_RIGS`. This turns on all `arms` rows at once; missing parameters are ignored.
4. Tune amounts for that character; Volt's numbers are not a starting truth. Extend the "other rigs" test in
   `live2dPose.test.ts`, which uses Shard.

Adding a new face or body value: `MoodFace` and `ARM_KEYS` (`mood.ts`), then `RANGES` and `armParams` (`live2d.ts`).
A parameter the physics reads also goes in `PHYSICS_INPUTS`. Calm mode must drop any new movement (`moodFrame`,
`poseShow`).

Check each change: standing and lying, both facings, calm mode, the HUD mascot and the desktop pet. Effects have fixed
positions, so a lying figure needs its own. Restart the dev server after swapping model files.

Learned on Volt (#48, #49):
- Rotating flat arm layers at shoulder and elbow does not read as a gesture. Paint a separate arm pose and crossfade it
  (`ParamArmWaveL/R`). Strip art mixed into the Live2D figure was rejected (style mismatch).
- Small brow bend and eye smile are hard to see at mascot size; judge in the app, not only in the Editor.
- Volt's rig is over the FREE caps (40 parameters), made on the PRO trial that ends about mid January 2027. Check this
  before planning more rigging.

## Cubism editing traps
- Opacity field stays grey until the slider is exactly on a key: type the value into the parameter field.
- Before each box-drag select another part, then the warp again: a drag starting on old selection handles moves or flips
  the selection, visible only when the key is reopened.
- Dragging the centre of an unselected warp moves the whole warp: box-select points.
- "Add parameter" inserts after the selected row.

## Character packs
A new mascot without code changes: a folder or `.zip` with `character.json` and Live2D model files, imported on the
Mascot page. The quickest example is an export of a built-in character (same page). Format and limits:
`src/shared/packs/manifest.ts`. A pack holds only `.json`, `.moc3`, `.png`, `.txt` and `.md` files (system files like
`desktop.ini` are skipped), at most 100 files, 20 MB each and 60 MB together. Only the files named in `character.json`
are copied, to `<userData>/character-packs/<name>/`.

| Key | Content |
| --- | --- |
| `format` | `1` |
| `name` | Up to 40 characters; a name in use gets a number. "Import as" on the page replaces it. |
| `persona` | Up to 600 characters, the system prompt of fresh speech lines (bank lines are shared). |
| `voice` | `neural` (`sid` Kokoro speaker, `speed`); optional Windows fallback `voices`, `pitch`, `rate`, `volume`; optional `wake` (`phrase`, `keywords` as the spotter's token lines, like `WAKE_KEYWORDS`). No `wake`: no wake word. |
| `models` | `stand` (required), `walk`, `sit`, each with `moc` and `textures` in the texture order of the export. `sit` also needs `seat`: `y` (the art row on the edge, model px) and `height` (figure height, fraction of the canvas). |
| `motion` | Optional: `walk` and `run` leg swing, `frontHair` (`nod` or `swing`), `gains` (`RigGains` in `shared/mascot/live2d.ts`), `arms: true` for a model with Volt's arm, blush, brow, tear and lean parameters. The defaults are calm. |
| `parameters` | Optional motion and expression mapping, the hub's name to the model's id, e.g. `{ "ParamMouthForm": "ParamMouthSmile" }`. Unlisted names are used as they are. |
| `signature` | `crystals`, `arcs`, `halo` or `none`. Arcs are placed along Volt's ribbons and coat. |
| `halo` | `true` when the highest art mesh is a halo, which the halo effect then follows. |
| `portrait` | Optional `.png` for the character picker. |

Paths are relative, with `/`. A pack has no sprite strips: it is always Live2D, and Shard's Illustrated art is drawn if
its model cannot load.
