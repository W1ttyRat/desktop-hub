# Live2D pet workflow (Volt, first done 2026-11-24/25)

How a flat anime character sheet became a layered Cubism model and an always-on-top desktop pet. Follow this for the
next character (Shard, Nyx, ...). Everything here was done with computer control (mouse + screenshots) plus a Python script,
no Krita or Cubism MCP server. Read "Known problems" before starting.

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
Reference implementation: `art-src/volt-layers/split_volt.py`, `volt-pet/`.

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

## Known problems / not done (Volt)
- Single front view: the head outline cannot turn. Only features shift. A real fix is 3/4 head art, or driving
  hair by the same amount as the head (re-key hair so it follows Angle X by a matching small amount).
  The pet's Body Z lean from the cursor moves long hair too much; it is currently 2.5.
- Thin light line across the skirt where jacket (upper body) meets skirt (lower body): extend the skirt layer
  upward under the jacket in the split script and re-import.
- Pupils do not slide (iris not under the eyeball deformers, Eyeball X/Y unkeyed).
- No pigtail physics, arm swing, Body X/Y, Angle Z, Mouth Form, Hair Front/Back motion.
- Fills for hidden parts are flat/blurred guesses; repaint in Krita for quality.
- Cubism's auto-generated hierarchy leaves a pigtail (`hair_tail_R`) under `Arm L Rotation`.
- Not integrated into the desktop-hub mascot system (that uses sprite sheets, see phases 33-37).

## Checklist for a new character
1. Sheet with flat magenta background, calm front pose, hair/ribbons/limbs clearly visible.
2. Copy `split_volt.py` -> new script; re-measure all coordinates; iterate on `_diag.png` until layers are right.
3. `.ora` -> Krita -> `.psd` -> Cubism (new model), mesh (interval 40), deformers, face motion at level 25.
4. Reparent face parts under Face Rotation and arms/hands under Breath; key blink, breath, Body Z, mouth, hair.
5. Texture atlas 2048, export moc3 as SDK 4.0 into `<name>-pet/model/`, copy `volt-pet/` app, change the model path.
6. Test with the cursor at both screen edges, zoom screenshots on face, hands and skirt, then fix and re-export.
