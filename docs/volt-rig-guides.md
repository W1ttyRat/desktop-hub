# Volt re-rig guides (issue 48, core set)

Hand rigging in Cubism Editor 5.3 PRO. Scope: eyelid, mouth, head and body, arms. Code (eased blink, new gains, arm
motion) comes later and is not part of these guides.

## Start state and rules
- Project: `art-src/volt-layers/volt3_v4.cmo3`, imported from `volt3_v4.psd`, auto mesh done (outside 35, inside 100,
  margin 8), deformers auto generated (step 0.1: check parents; `brows_*` and `mouth_lip_*` were left unplaced), saved.
  `volt3_v3*` is unusable: its PSD had no transparency.
- Save under a new name after each guide (`volt3_v3_g1.cmo3`, ...), so a bad step is never the only copy.
- Keep existing IDs (the code writes them every frame; see `src/shared/mascot/live2d.ts`): `ParamAngleX/Y/Z`,
  `ParamEyeBallX/Y`, `ParamEyeLOpen`, `ParamEyeROpen`, `ParamMouthOpenY`, `ParamMouthForm`, `ParamBrowLY/RY`,
  `ParamBreath`, `ParamBodyAngleZ`, `ParamHairFront/Side/Back`. Never rename them. New IDs are listed per guide.
- Layer names below are the PSD names. Group names are crossed: group `P_EyeR` holds the `_L` layers and `P_EyeL` the
  `_R` ones. Always go by the layer name. `_L` / `_R` are the sides used by the existing rig; keep L and R consistent.
- Export (after guide 4, or any time to test): File > Export For Runtime > moc3, Export Version SDK 4.0 / Cubism4.0.
  Core 5.1.0 rejects moc3 v6. Do not use 5.3 blend modes. Texture atlas 2048x2048, Automatic layout first.
- Traps (workflow doc, "Cubism editing traps"): opacity field is grey unless the slider is exactly on a key, so type the
  value; select another part before each box-drag; box-select points, do not drag an unselected warp's centre.
- Keep Angle caps in mind: old Volt rig capped X/Y at 17 / 14 (lash specks beyond). With the painted hidden areas of v3
  try more, but check every extreme in preview and record the real limit in `docs/live2d-pet-workflow.md`.

## Guide 1: Deformers and deforming eyelid

Drives: `ParamEyeLOpen` and `ParamEyeROpen`, 0..1, default 1. The eased blink in code only animates these two values
(1 to 0 fast, 0 to 1 slower, 0.15 to 0.25 s). Nothing else is needed in the rig for it.

Step 0, deformers (Volt, workflow doc section 4, steps 2 to 3):
1. Select all ArtMesh, Modeling > Deformer > Auto Generation of Deformer. Expand the tree and fix parents:
   - Face parts under Face Rotation: `face`, `mouth_*`, `eyewhite_*`, `iris_*`, `lid_*`, `lash_*`, `brows_*`,
     `blush_*`, `tear_*`, `hair_front_*`, `hair_side_*`, `ribbon_*`.
   - `upper_arm_*`, `forearm_*`, `hand_*` (and `hand_fist_*`, `hand_relaxed_*`, `hand_point_*`) under Breath.
   - Fix wrong ones: Remove ArtMesh, select the right deformer, Add to deformer hierarchy. Check the Deformer field in
     the Inspector per mesh.
2. Skip Generate Face Deformer. Run Generate Face Motion (finds the warps). Levels: Angle X face 14 / eye 18 / mouth 18,
   Angle Y 12 / 15 / 15 (or the max 25 for Volt's first rig). Guide 3 refines the turn.
3. Hair warps: `Hair` over hair, `Tail` (Hair Side) over `hair_tail_*`, `Lock` (Hair Front) over `hair_front_*`.
   Key on Angle X/Y, then Synthesize corners (ctrl+4). Hair Move Front / Side / Back as in workflow step 8.
4. Clipping: `iris_*` clipping ID = `eyewhite_*` of the same side. Keep draw order: eyewhite < iris < lid < lash.
5. Save as `volt3_v3_g1.cmo3`.

Eyelid, per side (L layers: `eyewhite_L`, `iris_L`, `lid_half_L`, `lid_closed_L`, `lash_open_L`, `lash_half_L`,
`lash_closed_L`; same with `_R` on `ParamEyeROpen`):
6. Key meshes, not the eye warps (FREE already uses those two parameters). Parameter `ParamEyeLOpen`: keys at 0, 0.5, 1
   (add the 0.5 key: Add parameter keys / Edit > Add 3 points at the parameter bar).
7. Opacity keys (type values):

| Layer | 0 (closed) | 0.5 (half) | 1 (open) |
| --- | --- | --- | --- |
| `lash_open_*` | 0 | 0 | 100 |
| `lash_half_*` | 0 | 100 | 0 |
| `lash_closed_*` | 100 | 0 | 0 |
| `lid_half_*` | 0 | 100 | 0 |
| `lid_closed_*` | 100 | 0 | 0 |
| `iris_*`, `eyewhite_*` | 0 | 100 | 100 |

   Crossfades hide a hard swap but ghost in between. To avoid ghosting, make the in-between keys 0.25 and 0.75 for the
   lid layers if preview shows a double lash: lids 100 at 0 and 0 at 0.25, half at 0.25 to 0.75 only.
8. Deform, do not only fade (this is the point of the re-rig): at key 0.5 and 0 push the `eyewhite_*` and `iris_*`
   top edge down with the Eye warp keys (ctrl+4 after the first key), so the visible slit follows the lid line. Iris
   keeps Eyeball X/Y keys from step 4 of the workflow (ctrl+d on a selected iris gives its Eyeball warp).
9. Preview check: drag `ParamEyeLOpen` 1, 0.5, 0, 0.5, 1 slowly and then quickly, at Angle X 0 and +-17, Eyeball X +-1.
   No lash specks at the turn extremes, no skin seam between lid and face, iris never visible under a closed lid.
   Repeat for R, then both at once.

PRO time savers: copy and paste the keyed L meshes' opacity keys to R (Edit > Copy all parameter keys on a
selected mesh, paste to the other mesh), edit form for the lid warps (Edit form), mirror editing (Modeling > Mirror
edit) when L and R share a shape. Known limits: Core 5.1.0 needs SDK 4.0 export; hidden areas are painted, so a lid
shape outside the painted art needs new layers.

## Guide 2: Mouth with open and form shapes

Drives: `ParamMouthOpenY` 0..1 default 0 (key 0, 0.5, 1) and `ParamMouthForm` -1..1 default 0 (key -1, 0, 1).
Layers: `mouth_inside`, `mouth_cover_upper`, `mouth_cover_lower`, `mouth_lip_upper`, `mouth_lip_lower`. Put them all
under one `Mouth` warp inside the Face Rotation parent (draw order: `mouth_inside` < covers < lips).

1. Open (`ParamMouthOpenY`): `mouth_inside` (oversized, already visible in the file) opacity 0 at 0, 100 at 0.25 and
   up. Set it to be clipped by nothing; the covers hide its excess:
   - `mouth_cover_upper` stays 100 and moves up with the upper lip; `mouth_cover_lower` moves down with the lower lip.
   - Key at 1: `mouth_lip_lower` and `mouth_cover_lower` down about 10 px of PSD space (arrow keys; box-select the
     two lower rows of the warp, drag one point); `mouth_lip_upper` up 2 px. At 0.5 half of that.
   - Draw order stays as above. If the inside shows past the covers, fix in the cover mesh, not by lowering opacity.
2. Form (`ParamMouthForm`): +1 smile: raise the two outer columns of the Mouth warp (corners up), lower the centre of
   `mouth_lip_lower` a touch. -1 sad: corners down. Keys at -1, 0, 1. Cheaper than the old flip trick and it
   keeps the lip line shape.
3. Four-corner generation (PRO): after keying Open and Form separately, use Modeling > Parameter > Synthesize corners
   (ctrl+4) on the Mouth warp so smile + open and sad + open combine. Open the corner keys (Open 1 x Form +-1) and
   fix by hand: the mouth must not tear at the corners.
4. Preview check: 3x3 grid of Open 0, 0.5, 1 against Form -1, 0, 1, plus Angle X +-17. No cover gaps, no inside
   leaking over cheeks, lip lines meet at 0.

Known limit: the code sets `ParamMouthOpenY` from speech and `ParamMouthForm` from mood, both clamped; ranges above
are exactly what it expects. Do not widen Open beyond 1.

## Guide 3: Wider head turn, body lean, twist, weight shift

Existing: `ParamAngleX/Y/Z`, `ParamBodyAngleZ`, `ParamBreath`. New IDs (add parameters; Add parameter inserts after the
selected row, so pick the row first): `ParamBodyAngleX` -10..10, `ParamBodyAngleY` -10..10, `ParamBodyLean` -1..1
(weight shift, side to side), default 0 each. Add `ParamBodyAngleX/Y` with the standard IDs; `ParamBodyLean` is custom.

Hierarchy: a `Body Rotation` rotation deformer (pivot at the hip, about the belt line of `jacket`) as a parent of
`jacket`, `upper_arm_*`, `forearm_*`, `hand_*`, `neck` and Face Rotation; `leg_*`, `skirt` stay out of it (feet stay
planted). Under it a `Body Warp` over the torso. Breath stays on top of both.

1. Head turn: `ParamAngleX` -30..30, `ParamAngleY` -30..30, `ParamAngleZ` -30..30 (standard ranges so any future
   gain fits; code limits via gains). Keys at -30, 0, 30 (add intermediate -15, 15 if the curve is not linear).
2. Face warps: re-do Face Motion levels to the max where it still looks right. Test at 24 first (gains in
   `live2d.ts` for Volt are currently 17 / 14 / 4). Face Warp: move the middle column (face centre line) for X and
   the middle row for Y; eyes and mouth move more than the outline. Hair warps follow (`ParamAngleX/Y` keys on Hair,
   Tail, Lock). Synthesize corners (ctrl+4).
3. Neck: `neck` keyed on Angle X/Y a little (the head slides over it); `hair_back` follows at half the face shift.
4. `ParamBodyAngleZ` -10..10: rotate Body Rotation +-3 degrees at +-10, shoulders (`upper_arm_*` root) move opposite
   by 4 px, head Angle Z counter-rotation 1 degree.
5. `ParamBodyAngleX` -10..10 (twist): Body Warp middle column shifts 8 px at +-10, `jacket` shape squeezes on the far
   side, arms follow the Body parent (shoulder near to camera moves up).
6. `ParamBodyAngleY` -10..10 (lean forward/back): Body Warp top row down/up 6 px, head Y follows 2 px.
7. `ParamBodyLean` -1..1 (weight shift): Body Rotation +-2 degrees, Body Warp hip row opposite 4 px, `skirt` hem
   follows 3 px; feet do not move. This is what the code will use for the weight shift while standing.
8. Breath stays at 2 keys (0 and 1): lift the top edge a little.
9. Preview check: sweep each parameter alone, then Angle X +-30 with Body X +-10 together, then Body Lean while arms
   are lifted. No tearing at the shoulder/jacket seam, no skin gaps at `neck`, no lash specks (cap the usable
   Angle at the value where they appear; note it).

PRO time savers: mesh copy and paste (for matching L/R `upper_arm_*` meshes), deform brushes for Body Warp (Warp
brush, smooth strength low), edit form for the whole body, extended interpolation on rotation deformers
(Inspector > Extended interpolation) to keep Angle Z arcs smooth.

Known limits: front view cannot turn the outline; only 3 key points per parameter unless added; Angle Z above about 8
degrees uncovers jagged hair at the tails (keep Z modest); Core 5.1.0 needs SDK 4.0.

## Guide 4: Arm, forearm and hand parameters

No arm parameters exist in code yet. New IDs (default 0, add after `ParamBreath` row), per side L and R (mirror
names; the code can pose arms independently):

| ID | Min | Default | Max | Key at min | Key at max |
| --- | --- | --- | --- | --- | --- |
| `ParamArmLA` / `ParamArmRA` (shoulder swing) | -1 | 0 | 1 | arm hangs behind, down 12 deg | arm out forward/up, 90 deg |
| `ParamArmLB` / `ParamArmRB` (elbow) | -1 | 0 | 1 | forearm straight (-20 deg) | forearm bent up 120 deg |
| `ParamHandL` / `ParamHandR` (wrist) | -1 | 0 | 1 | hand bent down 40 deg | hand bent up 40 deg |
| `ParamHandPoseL` / `ParamHandPoseR` | 0 | 0 | 3 | - | see below |
| `ParamArmThinkL` (painted thinking arm) | 0 | 0 | 1 | - | `arm_think_L` shown, left arm hidden |
| `ParamArmWaveL` / `ParamArmWaveR` (painted wave arm, screen left / right) | 0 | 0 | 1 | - | `arm_wave_*` shown, that arm hidden (`WaveHide` warp); `ParamHandL/R` also swings its forearm 14 deg (`WaveElbow`) |
| `ParamArmPointL` (painted pointing arm, screen left) | 0 | 0 | 1 | - | `arm_point_L` shown, left arm hidden (`PointHide L` warp) |
| `ParamArmStretch` (painted raised arms) | 0 | 0 | 1 | - | `arm_stretch_*` shown, both arms hidden (`StretchHide L/R` warps) |

Thinking arm: the sheet arm cannot reach the chin, so `ParamArmThinkL` = 1 swaps in the painted `arm_think_L` (parent
Breath, draw order 600, opacity 0 to 100). `Shoulder L` opacity goes 100 to 0 on the same parameter (at every
`ParamArmLA` key), which also hides the forearm and hands. This replaces the `thinking` pose values below.
The code eases `ParamArmThinkL` to 1 in the `thinking` state. The jacket side that shows then is trimmed and inked in
`split_volt_v3.py` (`SIDE`). Current model: `volt3_v7_g8.cmo3`, export in `g8-export/`.

Hand pose keys: 0 `hand_*` open (default), 1 `hand_fist_*`, 2 `hand_relaxed_*`, 3 `hand_point_*`. Opacity 100 on the
active hand layer at its key and 0 at the neighbours; hand layers share one rotation pivot at the wrist so the swap
never moves. Because the poses are discrete, key at 0, 1, 2, 3 exactly and keep them out of interpolation (set
the curve to stepped by keying neighbour points 0.01 apart, or key 0.5 steps with opacity 0 on both).

Deformers: per side `Shoulder` rotation (pivot at the shoulder joint, parent Body Rotation from guide 3, child
`upper_arm_*`), `Elbow` rotation (pivot at the elbow cut line, child of Shoulder, holds `forearm_*`), `Wrist` rotation
(pivot at the cuff edge, child of Elbow, holds all `hand_*`). Pivot positions come from the 26 px overlap at the
elbow and the cuff cut (workflow doc, Volt v3).

1. Create the three rotation deformers per side in that order (create with the mesh selected, then set Deformer back
   to the parent and drag the pivot; same trick as the walking hip in the workflow doc).
2. Shoulder (`ParamArmLA`): at +1 rotate +90 (arm out), at -1 rotate -12; key at -1, 0, 1. Extended interpolation on.
3. Elbow (`ParamArmLB`): at +1 rotate +120 (bent up), at -1 rotate -20. Key `forearm_*` shape deformation lightly (shorten
   sleeve at the bend, ~8 px) so the 20 to 26 px overlap hides the elbow seam.
4. Wrist (`ParamHandL`): +-40 degrees, key at -1, 0, 1.
5. Poses these parameters must reach (for the later code):
   - wave: A +0.7, B +0.9 (forearm up), wrist swings -0.5..0.5 (code oscillates `ParamHandL`).
   - point: A +0.6, B -0.3, hand pose 3.
   - stretch: A +1, B -0.8 (arm straight up), both sides.
   - cheer: both arms A +1, B +0.8, hand pose 1 (fist).
   - thinking: one arm A +0.4, B +1, hand pose 2, hand up near the chin; the other arm 0.
6. Preview check per pose above: set the values by hand and screenshot. No sleeve hole at the elbow, no wrist gap
   under `forearm_*` cuff, the hand does not cross `face` draw order wrongly (`hand_*` above `jacket`, below face parts
   only when held to the chin; if it must pass in front of the face, put hands above `P_Face` and key draw order, 800 at
   pose keys). Check mirrored side too.

PRO time savers: mirror editing for L/R, mesh copy and paste for forearm/hand pairs, edit form on the elbow bend,
multiple deformer parenting by drag in the tree.

Known limits: sleeve overlaps that uncover (see `volt3_check_arms.png`) are painted only to that extent; the checked
range is rest, arms out, forearms out, arms in. Beyond that, test in the preview and cut the key range. Core 5.1.0
needs SDK 4.0 export.

## After all four guides
Shipped (2026-12-03) from `volt3_v7_g9.cmo3`. Traps met: tiny strokes (`brows_*`, `mouth_lip_*`) get empty meshes
from auto mesh and degenerate warps. After adding manual meshes, move them to a sound warp, run Modeling > Edit Form >
Revert to Original on each keyform, then redo the texture atlas Automatic layout (otherwise they sample other art).
Restart the dev server after swapping model files, a reload alone can mix old and new.
Export to a scratch folder, load in the hub test profile, then replace `resources/live2d/volt/` files, run
`python scripts/clean-volt-texture.py` on `resources/live2d/volt/texture_00.png` (standing model only), and update
the atlas boxes if the layout changed.
