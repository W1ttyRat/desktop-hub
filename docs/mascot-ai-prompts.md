# Mascot AI art prompts (Gemini)

Original characters only (Shard, Volt, Nyx). Never name existing characters, artists, games or apps in a prompt.
Generate the character sheet first; attach the chosen sheet as the reference image to every clip prompt.

## 1. Character sheet
```
Character sheet of an original anime-style holographic netrunner girl named Shard. Full body, front view and
3/4 view side by side, same character, neutral standing pose. Slim, about 4 heads tall, big expressive cat-eye
eyes with cyan diamond-shaped irises and a small square highlight, pale lavender-white skin, pointed chin.
Hair: bright cyan, made of sharp blade-like shards, a crest swept up and back to the right, one bang on the left,
one long lock down the left side. Outfit: dark navy-black high-collar bodysuit, one diagonal cyan panel across
the chest, magenta collar, small magenta glyph marks on both cheeks, magenta boot tops, short split coat tails
from the hips. Clean thick dark outline, flat cel shading with two tones per color, light from the upper left.
Flat solid magenta (#FF00FF) background, no text, no watermark, no props.
```

Clean sheet for Live2D layers (attach the reference):
```
Generate an image: Character sheet of the same original character as in the attached reference image (<description>),
front view and 3/4 view side by side, arms held a little away from the body, mouth closed, no glow, no halo, no
scanlines, no glitch squares, flat solid magenta (#FF00FF) background, no text
```
See "1. Sheet" in `live2d-pet-workflow.md` for size and the separate part images.
`art-src/` is not in git (local only): back it up.

### Nyx Live2D (worked 2026-11-26, attach `nyx-sheet.jpg`)
A single front view in 3:4 downloads at 1792x2400, much taller than a two-view sheet. Green, not magenta.
```
Generate an image: Character sheet of the same original character as in the attached reference image (silver-white
long twin tails fading to purple at the tips, half-lidded lilac eyes, pale skin, dark plum kimono-style jacket with
very wide sleeves and glowing-color purple circuit lines drawn as flat paint, purple obi with a tied cord, black
pleated skirt, black thigh-high socks, black platform sandals with purple straps). One single figure only: front
view, neutral standing pose, full body, tall 3:4 portrait image, the figure filling the image height. Arms held well
away from the body so both wide sleeves are clear of the torso and skirt, with visible background gaps between
torso, sleeves and twin tails, and a gap between the two legs. Mouth closed. Twin tails are solid hair with smooth
clean tips: no pixel effect, no loose squares. No halo, nothing floating above the head, no glow, no scanlines, no
glitch squares. Clean thick dark outline, flat cel shading, light from the upper left. Flat solid bright green
(#00FF00) background, no shadow, no text.
```
Seated, as a follow-up in the same chat:
```
Generate an image: the same character with exactly the same outfit, colors and art style as the image you just made,
now sitting on a thin plain gray ledge, facing the viewer in front view, full body, one single figure. Both legs
hang down over the front of the ledge, relaxed, with a visible background gap between them. Hands rest on the ledge
beside the hips, wide sleeves clear of the torso and legs. The long twin tails fall behind and to the sides, not
covering the legs, torso or face. Head upright, eyes open and half-lidded, mouth closed. Tall 3:4 portrait image,
the figure filling most of the image height. The ledge is a simple straight horizontal bar. No halo, no glow, no
pixel effect, no loose squares, no text, no shadow. Clean thick dark outline, flat cel shading, light from the upper
left. Flat solid bright green (#00FF00) background.
```
Asking to move the twin tails in front of the ledge changed nothing visible; a short seat block request errored.

## 2. Clip strip template
```
Generate an image: Sprite sheet: the same character as in the attached reference image (<hair, outfit, boots>),
6 frames in a single horizontal row of equal-size cells with generous empty space between figures, full body in
every cell, facing the viewer. <clip text>. Head and body facing the viewer in every frame. Identical scale and
framing in every cell. Crisp clean frames only: no motion blur, no glitch or ghosting effects, no smearing. Clean
thick dark outline, flat cel shading, light from the upper left. Flat solid magenta (#FF00FF) background, no text,
no grid lines.
```
Clip texts:
- idle: breathing loop, shoulders rise in frames 2-3 and fall in 4-6, hair tips sway, eyes open, mouth closed.
- perch: sitting on a thin plain gray ledge, legs hanging over the front and swinging slowly, hands beside the hips.
- sleep: napping while standing, head tilted onto the chest, eyes closed, arms loose, tiny breathing bob
  (a "lying on her side" prompt was refused).
- walk: front-on walking cycle, arms swing opposite to the legs, a small body bob (8 frames worked for Volt and Nyx).
- happy: a joyful little hop, both arms up, big open smile.
- wave: one raised hand waves beside the head, cheerful smile.
- dance: hips sway left and right, one arm raised high then the other.
- think: finger on chin, other arm across the waist, eyes up and to the side.
- surprised: shoulders and hands lift beside the chest, eyes wide, small O mouth, tiny hop.
- stretch: rises onto the toes, both arms up overhead, eyes closed, then relaxes.

## Gemini notes
- New chat per clip with the sheet attached; check the thumbnail is in the prompt box, or it invents another
  character. At most two chats at a time. If it only generates as a second message, attach the sheet in the first.
- Start with "Generate an image:", otherwise it may error or answer with text only.
- 6 frames come out much cleaner than 8. Twin tails and wide hair overlap neighbours: use 3 frames (ping-pong as
  0,1,2,1) if a wide-gap request is ignored.
- "Held by the collar" prompts errored; try "floats a little above the ground".
- Check every cell and drop bad frames with `use` in `scripts/pack-ai-art.ts`.
- Hit an image limit: wait, do not upgrade.
- "Download full size" saves `Gemini_Generated_Image_*.jpg`: pick the file that is new after the click.
- Then add a row to `SHEETS` (or `OTHER.<char>`) in `scripts/pack-ai-art.ts`, `npm run pack:ai`, `npm run bake:styles`.

## Gemini vs ChatGPT on Volt hard parts (2026-12-02, issue #46)
Reference: `volt-sheet-d.jpg`, one chat per tool, same prompts (face with lifted bangs and full eyes, open mouth,
open hand and cuff), green background. ChatGPT was the free plan: about 3 images, then a daily limit.
- Face: both gave a clean front face with full forehead and full irises. Gemini kept Volt's brown eyes and up-do.
  ChatGPT redrew the hair as loose and parted, shifted the irises to amber and added a shirt and tie.
- Mouth: both gave a clean open smile with teeth and tongue, consistent with their own face.
- Hand: Gemini errored on the first wording (bent forearm and hand), worked on "arm from elbow to fingertips" with a
  clear five-finger palm, but the frame also held part of the other arm and head. ChatGPT gave a clean isolated hand
  and cuff with teal trim matching the outfit.
- Verdict: Gemini keeps identity better, ChatGPT isolates parts better but drifts on hair and eye colour. Use Gemini
  first, ChatGPT for hands and cuffs, always attach the sheet, keep prompts short and plain.
- Not tested: full eye whites as separate layers, multi-part sheets.

## See-through hosted demo on Volt (2026-12-02, issue #46)
Input: flattened Volt front (`_full.png`, magenta keyed to transparent), Space `24yearsold/see-through-demo`,
768 px, seed 42, split arms/eyes/ears on. About 95 s. Output: PSD with 24 layers at 768x768 (padded), so the head is
only about 110 px wide. Local copy and render script: `art-src/see-through/` (venv inside, `psd-tools`).
- Good: clean separate layers for back hair, front hair, face, eyewhite and irides (L/R), eyelash, eyebrow, ears,
  neck, topwear, bottomwear, legwear, footwear, and full left and right arms with cuffs.
- Weak: the face under the bangs keeps a baked-in pink hair shadow instead of clean skin. The mouth is an 11x2 px
  sliver (closed source, no interior). Hands are small and soft, fingers barely readable. Everything is blurry
  when scaled to the 2048 px texture.
- Verdict: use only as masks and underpaint (layer split, arm and hair outlines). Not a replacement for painting
  the face, mouth interior and hands from Gemini or ChatGPT art.

## Volt repaint parts via Gemini (2026-12-02, issue #47)
Chat with `volt-sheet-d.jpg` attached, follow-ups in the same chat, green background. Files in `art-src/ai/volt47/`.
- `face.jpg`: "head ... bust only ... bangs lifted up and away so the whole forehead and face are visible ... both eyes
  fully open with complete round irises and full white eye whites ... mouth closed". Clean forehead and irises, but a
  hard cast shadow across the face: ask for "flat even skin tone, no cast shadow" for underpaint.
- `face_open.jpg`: follow-up "same face again, zoomed in on the face only, centered, flat even skin tone ... mouth wide
  open in a happy smile showing teeth, tongue and the dark mouth interior". Flat skin, clean interior. Ribbons and
  the hair come out slightly different from the sheet, so use it for skin, eyes and mouth only.
- `hand.jpg`: "one single arm ... from the elbow to the fingertips, in the brown jacket sleeve with teal cuff trim, open
  hand with five clearly separated fingers, palm facing the viewer ... nothing else in the frame". Clean, isolated.
- Chrome control: type into the prompt box after clicking it (the first click can miss), scroll to the image, click its
  download icon, take the new `Gemini_Generated_Image_*.jpg` from Downloads (about 10 s).
- `back_hair.jpg`: "same character seen from directly behind, head and shoulders only, showing the full back of the
  hair: the up-do on top and both long twin tails with their teal ribbons". Clean, matches hair colour and ribbons.
- `lids.jpg`: "a 3 by 1 row of the same face ... left eyes fully open, middle half closed with heavy eyelids, right fully
  closed with a curved lash line". Same framing and flat skin in all three, usable as lid and lash references. The
  faces are cropped tight (hair outline cut off), so use them for the eye area only.
- `legs.jpg` (2026-12-03): same chat, sheet attached: "draw only the character's two bare legs and socks, front view,
  from the hips down to the boots, with no skirt, no jacket and nothing covering the thighs: the full upper thighs
  continue up to the hips with the same skin shading, same dark knee socks and brown boots ... flat even lighting,
  solid plain green background". Clean legs, but the frame starts at mid-thigh (thighs not full length): re-ask for
  "the full legs from the hip line, with space above the thighs" before using it for the thigh fill.
- `jacket_noarms.jpg`: follow-up "draw only the character's jacket seen from the front with both arms removed: no
  sleeves, no arms, no hands, no head, no hair ... shoulder seams and armholes open ... solid plain green background".
  Clean jacket body with open armholes (shoulder pads remain), usable as the jacket-under-sleeves fill reference.
- Typing into the prompt box in Chrome: the first `type` call can garble the text (partial repeat), so select all,
  delete and type again; send with Return.
- `legs_full.jpg`: asking for "legs only, zoomed out" kept cutting the thighs (it even dropped them). What worked, on
  the second try after one "encountered an error": "draw the whole character from the attached sheet, full body, front
  view, standing, head to boots, dressed only in a plain light grey t-shirt and plain light grey short shorts that end
  high on the thigh, with no jacket and no skirt ... the whole figure inside the frame with margin". Gave a front and
  a 3/4 figure with full thighs. Use the left (front) figure; the bg is a muted green, key it by colour distance.
- `hands3.jpg` (2026-12-03): sheet attached, new chat: "draw three copies of the character's left arm, stacked
  vertically in one image, each from the elbow to the fingertips, pointing right, in the same brown jacket sleeve with
  teal cuff trim ... Top: a closed fist. Middle: a relaxed loose hand with softly curled fingers. Bottom: a hand pointing
  with the index finger, other fingers curled. Nothing else in the frame, solid plain bright green background."
  First try, clean and consistent with `hand.jpg`. Click the text area before typing (the first `type` after the
  upload landed nowhere).

## Volt point and stretch arms (#49)
Attach `volt-sheet-d.jpg` in a new Gemini chat. Generated first try into `art-src/ai/volt49/`, split by `split_volt_v3.py`.
`point.jpg`: clean, thumb also raised, part of the jacket at the shoulder edge to cut off. `stretch.jpg` (same chat, the
prompt began "Now draw" and ended "No head, no body"): both arms, cut by the bottom edge just short of the shoulders.
- `point`: "draw only the character's left arm, from the shoulder to the fingertips, raised and pointing to the side at
  shoulder height with the index finger, the other fingers curled, in the same brown jacket sleeve with teal cuff trim,
  same line art and shading as the sheet. Nothing else in the frame, solid plain bright green background."
- `stretch`: "draw only the character's two arms, from the shoulders to the fingertips, raised straight up over the head
  with relaxed open hands, as seen from the front, in the same brown jacket sleeves with teal cuff trim, same line art
  and shading as the sheet. Nothing else in the frame, solid plain bright green background."

The arms from those two images looked pasted on (slim sleeves), so the rig (`volt3_v7_g28.cmo3`) now uses `point2.jpg`
and only the open hand of `stretch.jpg`. Both poses use the `point2` sleeve narrowed to 0.68 (as drawn it was too baggy), with the hands enlarged; the raised arms are that sleeve turned upward and mirrored. Gemini
refused or errored four times on baggy-sleeved raised arms.
- `point2`: "Draw only the character's left arm from this sheet, from the shoulder to the fingertips, raised and pointing
  to the side at shoulder height with the index finger, the other fingers curled and the thumb resting on them. The sleeve
  must be exactly the same as on the sheet: very baggy and oversized, wide and puffy at the forearm, with a large loose
  gathered cuff with teal trim that covers part of the hand, the strap and pocket on the upper arm, same brown fabric,
  folds, line art and shading. Same arm length as on the sheet. Nothing else in the frame, no body, no head, solid plain
  bright green background."

A thinking pose needs no new art: `arm_think_L` already works.
