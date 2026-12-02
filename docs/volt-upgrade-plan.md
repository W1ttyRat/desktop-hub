# Volt upgrade plan (issue 46)

Goal: decide everything before the Cubism PRO trial. The user starts the 42-day trial; nothing here does. Art is for
the app only (no selling). Never copy parts from Live2D sample models.

## Audit (from the exported .moc3, `python -I scripts/art/audit_moc3.py`)
| Model | Parameters / 30 | Art meshes / 100 | Deformers / 50 |
| --- | --- | --- | --- |
| volt (stand) | 27 | 28 | 24 (20 warp, 4 rotation) |
| volt-walk | 29 | 7 | 6 |
| volt-sit | 28 | 9 | 5 |

- All three are under the FREE caps. Parameters are close (walk 29, sit 28), which is not a constraint: the upgrade is
  rigged and edited in PRO, which has no such caps.
- Parameters are the same 27 standard ones in every model plus `ParamWalk`/`ParamStep` (walk) or `ParamLegSwing` (sit).
  No arm, cloth or physics parameters exist yet.
- Known glitches (from the workflow notes, not re-inspected here): lash specks beyond Angle X/Y 17 / 14, jagged hair
  uncovered by tails at Angle Z 8, smeared hidden areas (face under bangs, neck, legs under skirt, hair_back), head
  outline cannot turn. Specks by the brows, pigtail slivers and the eyelid crease need a by-eye pass in the editor.

## Layer list for the upgrade
Keep existing names (`docs/live2d-pet-workflow.md`). Add, each as its own clean layer with the hidden part painted:
- Arms: `upper_arm_L/R`, `forearm_L/R`, `hand_L/R` (open hand), jacket under each sleeve. Clear gap to the torso.
- Head: full `face` (under bangs), `hair_front` split into 3 locks, `hair_side_L/R`, `hair_back` in 2 layers, `tail_L/R`
  split in 2 segments each.
- Eyes: full `eyewhite`, `iris`, `highlight`, `lash`, `lid`; brows separate.
- Mouth: `mouth_closed`, `mouth_open`, `teeth`, `tongue`, interior fill.
- Body: `torso`, `jacket` front and back panels, `skirt` in 2 layers, `legs`, `boots`, ribbons.

## Parameter plan (needs PRO past 30)
- Keep the 27 standard ones.
- Arms: `ParamArmLA/RA` (upper arm angle), `ParamArmLB/RB` (forearm bend), `ParamHandL/R` (open or fist). Gestures:
  wave, point, hold chin.
- Turns: head `ParamAngleX/Y/Z` with a 3/4 head layer set (head outline turns), `ParamBodyAngleX/Y/Z` with a torso warp.
- Expressions: `ParamEyeLForm/RForm`, `ParamBlush`, `ParamTear`, `ParamMouthWide`.
- Physics (physics3.json, authored in the editor): hair front, side, back, tails, skirt hem, coat tails, ribbons; inputs
  Angle X/Z and Body Angle X. Check that the hub runtime reads physics before spending time (not verified here).

## Style notes
Bold silhouette, few tiny details, clear gaps between limbs, hair and torso, flat key background, calm front pose, no
glow on the outline, arms clear of the coat.

## Open: needs the user (not done)
- Test Gemini and ChatGPT on the hard parts (face under bangs, full eye whites and irises, mouth interior, forearm and
  hand) with the user's own accounts; ask before sending art anywhere new.
- Optional See-through layer demo (hosted; ask before uploading).
- Tools: Krita MCP (community, unaudited) and an image generation MCP (separately billed keys) are not recommended; an
  image prompting skill is optional, and `docs/mascot-ai-prompts.md` already covers it.
- Approve this layer and parameter plan.

## PRO trial checklist
1. Read the editor licence on trial use (Live2D help: demonstration, evaluation and training, not commercial) and check
   whether a trial was already used on this machine or account.
2. Confirm an SDK 4.0 / Cubism4.0 export still loads in the hub (Core 5.1.0 rejects moc3 v6, unverified).
3. List what to finish in the 42 days: layers, rig, parameters, physics, export of stand, walk and sit.
4. Back up every `.cmo3`, `.psd` and `art-src/` (local only, gitignored) before starting.
5. After the trial: files exported during the licence stay usable; later edits past the FREE caps need PRO (about $13
   for one month, unverified price).
