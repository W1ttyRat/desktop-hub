# Live2D pet workflow (Volt, first done 2026-11-24/25)

How a flat anime character sheet became a layered Cubism model and an always-on-top desktop pet. Follow this for the
next character (Shard, Nyx, ...). Everything here was done with computer control (mouse + screenshots) plus a Python script,
no Krita or Cubism MCP server.

## Pipeline
```
art-src/ai/<name>-sheet.jpg (magenta #FF00FF background, front + 3/4 view)
  -> art-src/<name>-layers/split_<name>.py   (Python: key + split into layers + fill hidden parts)
  -> <name>_front.ora   (OpenRaster, layers + named groups)
  -> Krita: open .ora, Save As .psd           (only to get a PSD; no editing needed)
  -> Cubism Editor: PSD -> model, meshes, deformers, parameters, save .cmo3
  -> File > Export For Runtime > moc3 (SDK 4.0 format!) -> <name>-pet/model/
  -> Electron + pixi-live2d-display app (<name>-pet/)
```
Reference implementation: `art-src/volt-layers/split_volt_v2.py`, `volt-pet/`. For a new character also read the
"Shard" and "Second pass" sections below: they replace parts of steps 1-4.

## Local-only files (back them up separately)
`art-src/` is in `.gitignore`. Only the `split_*.py` scripts are tracked, so they cannot run from a fresh clone. They use
paths relative to the repo root, so run them from there. Not in git:
- Script inputs in `art-src/ai/`: `shard-sheet-v2.jpg` (`split_shard.py`, `split_shard_walk.py`), `ai-perch.jpg`
  (`split_shard_sit.py`), `volt-sheet-d.jpg` (`split_volt.py`, `split_volt_v2.py`, `split_volt_walk.py`), `volt-ai-perch.jpg` (`split_volt_sit.py`),
  `nyx-sheet-live2d.jpg` (`split_nyx.py`), `nyx-sheet.jpg` (`split_nyx_walk.py`), `nyx-ai-perch-live2d.jpg`
  (`split_nyx_sit.py`).
- Cubism projects with the hand-made rigging, which the scripts cannot recreate. Current: `shard-layers/shard_front0.cmo3`,
  `shard_walk.cmo3`, `shard_sit.cmo3` (same folder) `volt-layers/volt2.cmo3`, `volt_walk.cmo3`, `volt_sit.cmo3`,
  `nyx-layers/nyx_front.cmo3`, `nyx_walk.cmo3` and `nyx_sit.cmo3`. Older iterations sit next to them.
- The `.psd` files those projects were imported from (same two folders).

## Tools and access
- **Krita (x64)** and **Live2D Cubism Editor 5.3** are native apps. `request_access` names: `"Krita (x64)"`,
  `"Live2D Cubism Editor 5.3"`. Cubism's window is owned by a bundled `java.exe`; also grant `"Java"` /
  `java.exe` (`c:\program files\live2d cubism 5.3\app\jre\bin\java.exe`) or screenshots show it masked.
  Pet window needs `electron.exe` (the one under `volt-pet\node_modules`).
- Switching apps: `open_application` often does not bring the window forward. Click the taskbar icon or the
  window title instead. Keystrokes are refused while Claude's own window has focus: click the target app first.
- Use Bash for everything that is not a GUI (python script, npm, copying files). `ctrl+o` -> type path -> Enter
  works in both apps (typing goes through the clipboard).
- A locked screen or a `shellhost.exe` window blocks control. Ask the user to unlock.
- Cubism FREE version is enough but limited: max **2 parameters per object**, **1 texture** (2048x2048 works),
  no PRO features. Choose "Start as FREE version" on the licence prompt.

## 1. Prepare the sheet
- The Volt sheet is 2816x1536. The script crops the front figure using coordinates in a 2000-px-wide preview
  frame (`S = width/2000`). **Re-measure the crop box and every `box(...)` region for a new character**: view the
  sheet, read coordinates off the image, do not reuse Volt's numbers.
- The key: `m = min(R,B) - G`, alpha = `1 - clip((m-70)/110, 0, 1)`, then drop speckle with a binary opening and
  remove a 2-px magenta fringe ring at the silhouette. Needs the background to be flat magenta.

## 2. Split script (`split_<name>.py`)
Region + colour masks in HSV, applied in priority order with `take(name, mask)` (a pixel belongs to the first layer
that takes it). Order matters; Volt's order: mouth, eyes, brows, ribbons, face, hair_front, pigtails, hands, legs,
neck, boots, socks, skirt, shirt_tie, jacket, leftovers. Check with the `_diag.png` (each layer in its own colour).

Layers wanted for rigging (names are used later, keep them):
`hair_back, hair_tail_L/R, boots, socks, legs, neck, skirt, jacket, shirt_tie, hands, arm_L/R, face, mouth,
mouth_open, eyewhite_L/R, iris_L/R, lash_L/R, brows_L/R, hair_front, ribbons_L/R, misc`.

Filling parts that are hidden in the sheet (flat/blurred guesses, repaint by hand in Krita for quality):
- face under bangs and in the eye holes: `smear()` = nearest-valid-pixel colour + gaussian blur;
- neck down behind the collar, legs up under the skirt (smear), hair_back (head-sized blob, 0.75x hair colour);
- eye split: lash = dark pixels, iris = saturated amber, eyewhite = pale pixels near the iris + a filled hull;
- mouth: small box of mouth pixels; `mouth_open` = drawn ellipse (dark + tongue), faded in by the Mouth Open param;
- arms: sleeves split off the jacket along a vertical seam, jacket filled under them.
- "bleed": structural layers are dilated 3 px into real neighbouring pixels so deformed meshes leave no seams.

Output `.ora`: `mimetype` first and stored uncompressed, `stack.xml`, `data/<layer>.png` (all full canvas size,
x=0,y=0), `mergedimage.png`, thumbnail. **Part groups** (Cubism "Parts" = PSD groups) are needed by the face-motion
tool: `P_Face, P_EyeL, P_EyeR, P_BrowL, P_BrowR, P_Mouth`. Cubism's "L" is the character's left, which is the
image's right: `*_R` layers go in `P_EyeL`/`P_BrowL`.

Visual check before importing: composite the layers over a coloured background with and without the front
layers (see the `_check.png` snippets in git history/session) and look at the face, hands and edges.

## 3. Krita step
Open the `.ora`, Save As `.psd` (ctrl+shift+s). Krita is only a converter here. Name each iteration
(`v2`, `v3`...) so an import never overwrites a file Cubism has open.

## 4. Cubism steps (coordinates assume the 1389x868 screenshot frame with the window maximised)
1. `ctrl+o` the PSD -> "Create new model from PSD file" -> OK. Close the Home window.
2. Select all parts, ArtMesh tool, **Automatic mesh generation**; set the outside-vertex interval to **40**, wait
   ~15 s, confirm (blue check). Modeling > Deformer > **Auto Generation of Deformer** -> OK. Save as `.cmo3`.
3. Modeling > Parameter > Auto Generation of Face Motion > **Generate Face Deformer**: map Face=P_Face's
   Face Warp, Eye L/R, Eyebrow L/R, Mouth. Then **Generate Face Motion**: press Angle X, Angle Y and Corners.
   Each opens an "Adjust Face Motion" dialog that defaults to level 10: **drag all face/eye/brow/mouth
   movement and deformation sliders to 25 (max)** every time, or the head barely moves. This was the first big
   bug ("hair moves but head does not").
4. Blink: select the three eye meshes (lash, iris, eyewhite) of one eye, pick the EyeL/EyeR Open parameter, add 2
   keyform points, set the parameter to 0 and squash the eye meshes vertically to a line, back to 1. Free-version
   limit blocks keying the eye *warp deformers* (they already use 2 params for Angle X/Y), so key the meshes.
5. Breath: Breath deformer, param Breath, 2 keys, lift the top edge a little at 1.
   Body Z: Upper Body Warp Z, 3 keys (-10/0/+10), drag the top row of grid points sideways (select by
   box-drag over the row, then drag one selected point).
6. Mouth Open: import `mouth_open` (re-import: pick the existing model, then "Replace [old .psd]" so rig and
   keys are kept; answer Yes to deleting the unused source image). Set its deformer to Mouth Warp, draw order
   600, keys at Mouth Open 0/1, **opacity 0 at 0, 100 at 1**.
7. Pigtails: select both pigtail meshes, Hair Move Side, 3 keys, box-select the lower points and nudge sideways
   at +1 and -1.
8. Save. Export For Runtime > moc3 (below).

### Reparenting after auto-generation (important)
The auto tools attach things to the wrong parents. Check every mesh/deformer's Deformer field in the Inspector
(select, then read) and fix with the dropdown:
- `P_Face` Face Warp, Eye L/R Warp, Mouth Warp, Eyebrow L/R Warp must be under **Face Rotation**, not the
  root, or the face stays still while the hair (already under Face Rotation) moves.
- `hands` and both arms must all be under the same upper-body deformer (**Breath**). By default `arm_L` and
  `hands` landed on Lower Body Warp and lagged/doubled.
- Dropdown lists differ per selection and scroll; read a screenshot before clicking. An accidental change can
  be reverted with ctrl+z, but verify in the Inspector, the undo is not always obvious.

## 5. Export (the moc3 version trap)
File > Export For Runtime > Export as moc3. In "Export settings" set **Export Version = For SDK 4.0 / Cubism4.0**.
The default (5.3) writes moc3 v6 and the `live2dcubismcore.min.js` we ship (Core 5.1.0) fails with
"Core unsupport later than moc3 ver 5". Texture atlas: Modeling > Texture Atlas > Edit, new texture 2048x2048,
"Set automatic layout", OK, before the first export. Save to `<name>-pet/model/<name>.moc3`; overwrite prompts
(moc3, then model3.json) need Yes. It writes `.model3.json`, `.cdi3.json` and `<name>.2048/texture_00.png`.
No physics/motion files are exported yet.
Volt: after copying a new export to `resources/live2d/volt/`, run `python scripts/clean-volt-texture.py` on its
`texture_00.png` (phase 45). Its boxes are in atlas px, so check them if the atlas layout changed.

## 6. The pet app (`volt-pet/`)
Electron main + preload + `index.html` + `renderer.js`. Libraries: `pixi.js@6.5.10`, `pixi-live2d-display@0.4.0`
(cubism4 build), and Live2D's `live2dcubismcore.min.js` downloaded to `vendor/` from
`https://cubism.live2d.com/sdk-web/cubismcore/live2dcubismcore.min.js` (proprietary licence: ask the user
before downloading, it is not in git).
- Window: transparent, frameless, always on top (`screen-saver` level), skip taskbar, 340x640 at the bottom
  right. The main process sends cursor position (50 ms timer) to the page.
- `renderer.js` drives parameters in `beforeModelUpdate`: ParamAngleX/Y from the cursor (current gains 20 / 15
  degrees; larger distorts the far eye), eyeballs, breath, body Z, hair, random blink, mouth on double-click.
- CSP needs `'unsafe-eval'` (pixi). The page loads no remote content.
- Drag to move (manual `move-by` IPC), right-click = Quit.
- To restart after a re-export: kill the Electron processes whose path is under `volt-pet`, then `npx electron .`.
  Check `[page]` log lines for errors.

## Checklist for a new character
1. Sheet with flat magenta background, calm front pose, hair/ribbons/limbs clearly visible.
2. Copy `split_volt_v2.py` -> new script; re-measure all coordinates; iterate on `_diag.png` until layers are right.
3. `.ora` -> Krita -> `.psd` -> Cubism (new model), mesh (interval 40), deformers, face motion at level 25.
4. Reparent face parts under Face Rotation and arms/hands under Breath; key blink, breath, Body Z, mouth, hair.
5. Texture atlas 2048, export moc3 as SDK 4.0 into `<name>-pet/model/`, copy `volt-pet/` app, change the model path.
6. Test with the cursor at both screen edges, zoom screenshots on face, hands and skirt, then fix and re-export.

## Shard (done 2026-11-25): what was faster or better than Volt
- `art-src/shard-layers/split_shard.py` (polygons, not colour regions), `shard_front.cmo3`, `shard-pet/`. Sheet: `shard-sheet-v2.jpg`.
- Coordinates were read off 2x crops of the sheet (`K = 2`). Art is symmetric, so glitch bars were replaced by mirrored pixels.
- In the "Auto Generation of Deformer" dialog, expand the tree and fix wrong parents there (Remove ArtMesh, select the
  right deformer, Add to deformer hierarchy). No reparenting was needed afterwards.
- Skip "Generate Face Deformer": "Generate Face Motion" finds the auto-generated warps by itself. Levels used:
  X face 14 / eye 18 / mouth 18, Y face 12 / eye 15 / mouth 15.
- Hair: a `Hair Warp` around all hair, keyed on Angle X/Y (box-select the grid, drag one purple point), then
  Modeling > Parameter > Synthesize corners (ctrl+4). This fixes "face moves but hair does not".
- Irises are clipped to the eye whites (Clipping ID) and the Eyeball warps are keyed on Eyeball X/Y, so pupils slide.
- Extra keys: Angle Z (Face Rotation), arms on Breath, Hair Move Front / Side (hair), Hair Move Back (coat tails).
- Limits: front view only; hidden skin is a smeared fill; no physics file, Body X/Y or Mouth Form.
- Blink: drawn `lid_L/R` layers (skin patch + lash curve) under the Eye warps, opacity 100 at Open 0 and 0 at Open 1; lash,
  iris and eyewhite fade to 0. New layers after a re-import land in a `<psd> (Correspo...)` part: mesh them, set the Deformer,
  then in the texture atlas double-click them and run Automatic layout. The pet snaps the blink (no half-closed state).
- Limits of the front-view rigs: the head outline cannot turn; hidden areas are smeared fills (repaint in Krita for
  quality). Gemini refused or failed to make extra art for them.
- A light line where the jacket meets the skirt: extend the skirt layer up under the jacket in the split script and
  re-import.
- The hub uses these models: copy `<name>.moc3` and `texture_00.png` to `resources/live2d/<name>/`.

## Second pass (2026-11-25): physics, expressions, art
- Working Shard rig is now `art-src/shard-layers/shard_front0.cmo3` (`shard_front.cmo3` is the older one, before v4 art and expressions).
- Physics is three damped springs in `renderer.js` (hair side, hair top, coat), pushed by head turns and window drags. Chosen over
  `physics3.json` because pixi-live2d-display evaluates that before our parameters are set, and an export rewrites `model3.json`.
- Expressions keyed in Shard: Brow L/R Y on the Eyebrow Position warps, Mouth Form (mouth mesh flipped vertically at +1 = smile).
- Re-meshing a keyed mesh (bigger art after a re-import) keeps its keys and opacity.
- Volt was redone with the Shard method: `split_volt_v2.py`, rig `volt2.cmo3` (the old `split_volt.py` and `volt_front_v5.cmo3` are superseded).
  Mesh interval 35, margin 8 (small face). Warps: Hair, Tail (Hair Side), Lock (Hair Front). Angle X/Y capped at 17/14 in `renderer.js`
  (lash specks show beyond that); Angle Z stays small because the tails uncover jagged hair behind the sleeves at 8 degrees.
- Art checklist: 2000+ px tall figure, flat background, no glow or glitch effects on the outline, arms clear of the coat, then separate
  images with the same framing for: bald head/full face, each hair piece, body without arms, closed eyes, open mouth, 3/4 head.
- FREE limits used: 28/100 meshes, 25/50 deformers, 27/30 parameters, 1 texture. PRO not needed yet.

## Walking model (Shard, phase 42, 2026-11-26)
- `art-src/shard-layers/split_shard_walk.py` -> `shard_walk.ora` -> Krita Save As `.psd` -> `shard_walk.cmo3`. Seven layers,
  mesh interval 40 outside / 60 inside, no auto deformers: everything by hand.
- Per leg: warp "Leg Step" around the mesh, then a rotation deformer "Hip" as its parent. The rotation appears in the wrong
  place: set the warp's Deformer to Root, drag the rotation to the hip, set the warp's Deformer back. The status bar shows
  the cursor in PSD pixels (hips: far 375,945 and near 280,945).
- `ParamWalk` -1/0/1: positive angle is clockwise. +1 = far leg -16, near leg +16; -1 the opposite.
- `ParamStep` -1/0/1: box-select the two lower bezier rows of the warp and press Up 12 times (far leg at +1, near at -1).
  Dragging one green point moves only that point; arrow keys move the whole selection.
- Head rotation at the neck (Angle Z, +-30 -> +-15 degrees), a Breath warp over head rotation and torso, lids opacity 100 at
  EyeOpen 0 and 0 at 1.
- Export as SDK 4.0; copy `shard_walk.moc3` to `resources/live2d/shard-walk/shard-walk.moc3` (hyphen) and
  `shard_walk.2048/texture_00.png` next to it.
- Testing: the roamer chooses walks itself. Turn "nap when I'm away" off while testing (restore after); the Mascot panel
  preview copies the walk at a large size.

## Walking model (Volt, phase 46, 2026-11-26)
- `split_volt_walk.py` -> `volt_walk.ora`, then the Shard walk steps above unchanged. Hips in PSD pixels: far 444,838
  and near 324,834. The neck pivot is about 390,365.
- Pigtails are their own bottom layer under Head Tilt, so they stay behind the sleeves and follow the head.
- Leg masks: take everything below a hand-traced hem line, then give the hem's dark outline back to the torso, or it
  shows as a loose line when a leg swings.
- Head Tilt: create it with one lid selected, set that lid back to Root, drag the pivot to the neck, then set the
  Deformer of head, lids and tails together.
- Do not reopen Cubism with computer control while it runs: that starts a second copy.
- Export copies to `resources/live2d/volt-walk/volt-walk.moc3` (hyphen). No texture clean-up script for this atlas.

## Seated model (Shard, phase 43, 2026-11-26)
- `split_shard_sit.py` -> `shard_sit.ora` -> Krita `.psd` -> `shard_sit.cmo3`. Mesh 40 outside / 60 inside, margins 10.
- The drawn ledge is painted magenta before keying. Glitch bars on outlines: rebuild rows along the edge slope. Do not
  inpaint every mint pixel: that also smears the glow rim.
- Legs: one warp per leg, `ParamLegSwing` -1/0/1: box-select the two lower rows and press arrows, then the bottom row again.
- Opacity keys: the field stays grey until the slider is exactly on the key; type the value into the parameter field.
- Head: Head Turn warp (Angle X/Y, move only the middle column, then ctrl+4) under a Head Tilt rotation under Breath.
- Re-import with "Replace [old .psd]" keeps the keys. Copy the export to `resources/live2d/shard-sit/shard-sit.moc3`.

## Seated model (Volt, phase 47, 2026-11-26)
- `split_volt_sit.py` -> `volt_sit.ora` -> `volt_sit_v2.psd` -> `volt_sit.cmo3`. Mesh 35 outside / 55 inside, margins 9,
  then the Shard seated steps. Layers: tails, two legs, skirt, torso, head, mouth, two lids.
- The skirt is its own layer in front of the legs. The pigtails are under Head Tilt (+-6 degrees at Angle Z +-30).
- The script foreshortens the legs. After a re-import with shorter art, re-mesh those layers and run Automatic layout.
- Warp keys: before each box-drag, select another part and then the warp again. A drag that starts on the handles of the
  previous point selection moves or flips the whole selection, and it only shows when the key is viewed again.
- Add parameter puts the new one after the selected row, not at the end of the list.
- Krita's command-line export hangs while Krita is open; use the window. Copy to `resources/live2d/volt-sit/volt-sit.moc3`.

## Standing model (Nyx, phase 50, 2026-11-26)
- `split_nyx.py` -> `nyx_front.ora` -> Krita `.psd` -> `nyx_front.cmo3`. Green key, 26 layers. Mesh 40 outside / 60
  inside, margins 10.
- In Auto Generation of Deformer, move the sleeves under Breath, and the halo and all hair out of Face Warp to Face
  Rotation, or the long tails stretch the face warp.
- Face motion levels as for Shard. Then a `Hair Warp` over the front hair and side locks (Angle X/Y, ctrl+4).
- Lids, mouth, brows (arrow keys) and hair are keyed on the meshes. Mouth Form +1: flip the mouth with the box handle.
- Select an iris and press ctrl+d to get its Eyeball warp.
- No walk, seated model or `nyx-pet/` app. Export copies go to `resources/live2d/nyx/`; no texture clean-up.


## Walking model (Nyx, phase 51, 2026-11-26)
- `split_nyx_walk.py` -> `nyx_walk.ora` -> `nyx_walk.psd` -> `nyx_walk.cmo3`, the Shard and Volt walk steps. Hips in
  PSD pixels: far 669,892 and near 562,892. Neck pivot 602,488. Head Tilt +-6 degrees at Angle Z +-30, with the tails,
  lids and halo under it. Mesh 40 outside / 60 inside, margins 10.
- Compare the walking and standing figure's width left and right of the feet (as a share of its height) before rigging.
  If the walking one is wider than the canvas allows, `placeFigure` shrinks it and she jumps in size on the first step.
- Re-import after moving art: "Replace [old .psd]", re-mesh the moved layer (change an interval and back to force it),
  then run Automatic layout in the texture atlas.
- Export copies to `resources/live2d/nyx-walk/nyx-walk.moc3` (hyphen). No texture clean-up script.
- Cubism opens the export folder in Explorer after each export; close it before sending keys.

## Seated model (Nyx, phase 52, 2026-11-26)
- `split_nyx_sit.py` -> `nyx_sit.ora` -> `nyx_sit.psd` -> `nyx_sit.cmo3`. Layers: tails, two legs, skirt, torso, head,
  mouth, two lids, halo. Mesh 40 outside / 60 inside, margins 10.
- Deformers by hand: Breath (torso, Head Tilt) > Head Tilt (halo, tails, Head Turn) > Head Turn (head, mouth, lids);
  one Leg Swing warp per leg. Head Tilt +-6 degrees at Angle Z +-30, pivot at PSD 799,775.
- Head Turn: box-select only the centre point and its handles, 9 arrow presses for X, 7 for Y, then ctrl+4.
- Leg Swing: only the outer leg moves at each end (image right at +1, left at -1): lower two rows, then the bottom
  row, 12 arrow presses each. At 0 neither moves.
- Dragging the centre of an unselected warp moves the whole warp; select points with a box instead.
- Export copies to `resources/live2d/nyx-sit/nyx-sit.moc3` (hyphen). No texture clean-up script.
