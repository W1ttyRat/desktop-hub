# Shard: AI image prompts (phase 35)

Original character only. Never name existing characters, artists, games or apps in a prompt.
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

## 2. Clip: idle (6 frames)
```
Sprite sheet: the same character as in the reference image, 6 frames in a single horizontal row of equal-size
cells. Idle breathing loop: shoulders rise slightly in frames 2-3 and fall in 4-6, hair tips sway gently, eyes
open in every frame, mouth closed. Identical scale, framing and foot position in every cell, feet on the same
baseline, full body visible, facing the viewer. Clean thick dark outline, flat cel shading, light from the upper
left. Flat solid magenta (#FF00FF) background, no text, no grid lines.
```

## 3. Clip: perch (6 frames)
```
Sprite sheet: the same character as in the reference image, 6 frames in a single horizontal row of equal-size
cells. Sitting on a thin horizontal ledge at the bottom of each cell, legs hanging over the front edge and
swinging slowly back and forth, hands resting on the ledge beside her hips, relaxed smile. Identical scale and
hip position in every cell. Clean thick dark outline, flat cel shading, light from the upper left. Flat solid
magenta (#FF00FF) background, the ledge as a plain gray bar, no text, no grid lines.
```

## 4. Clip: sleep (6 frames), as generated
A "lying on her side" prompt was refused by Gemini ("interests of third-party content providers"); standing nap works.
```
Create an image: Sprite sheet: the same character as in the attached reference image (cyan shard hair, navy bodysuit,
magenta collar and boots), 6 frames in a single horizontal row of equal-size cells, full body in every cell. Napping
loop: standing upright with head tilted down onto her chest, eyes closed, arms hanging loosely, a tiny breathing bob
(shoulders rise in frames 2-3, fall in 4-6). Identical scale and foot position in every cell, feet on the same
baseline. Crisp clean frames only: no motion blur, no glitch or ghosting effects, no smearing. Clean thick dark
outline, flat cel shading, light from the upper left. Flat solid magenta (#FF00FF) background, no text, no grid lines.
```

## Notes from the first run (2026-11-23)
- Attach `art-src/ai/shard-sheet-v2.jpg` in a NEW chat for each clip (one image per chat is the limit; a long chat answers
  "reached the image generation limit"). Check the thumbnail is in the prompt box before sending, or Gemini invents a
  different character.
- Add "Crisp clean frames only: no motion blur, no glitch or ghosting effects": the idle sheet came back with two smeared
  frames without it (`scripts/pack-ai-art.ts` drops them with `use`).
- Each sheet is 3168 x 1344 or 4128 x 1024; the pack script reads any size. Gemini sometimes offers two answers (A / B): take the one with 6 full-body cells.

Next clips to write (see phases 33-34): happy, wave, dangle, walk, laydown. Add a row to `SHEETS` in `scripts/pack-ai-art.ts` per accepted sheet, then `npm run pack:ai`.

## Phase 36 prompts (all start with "Generate an image: Sprite sheet: the same character as in the attached reference image (cyan shard hair, navy bodysuit, magenta collar and boots), N frames in a single horizontal row of equal-size cells with generous empty space between figures, full body in every cell, facing the viewer.")
Then, per clip: walk (8): "front-on walking cycle: arms swing opposite to the legs, one knee raised and the other foot planted, a small body bob"; happy (6): "a joyful little hop, both arms thrown up at the top, big open smile"; wave (6): "one arm raised and the hand waves side to side beside her head, other arm relaxed, cheerful smile"; dance (6): "she sways her hips left and right, one arm raised high then the other"; think (6): "one hand with a finger on her chin, other arm folded across her waist, eyes up and to the side, head tilting side to side"; surprised (6): "shoulders and both hands lift beside her chest, eyes wide, small open O mouth, a tiny hop"; stretch (6): "rises onto her toes and reaches both arms up over her head, eyes closed, then relaxes". Always end with: "Head and body facing the viewer in every frame. Identical scale and framing in every cell. Crisp clean frames only: no motion blur, no glitch or ghosting effects, no smearing. Clean thick dark outline, flat cel shading, light from the upper left. Flat solid magenta (#FF00FF) background, no text, no grid lines."
Notes: asking for 6 frames with "head and body facing the viewer" gave far cleaner sheets than 8 frames (8-frame walk / dance came back with crossed legs, turned bodies with front faces, or an error). Generate one chat per clip, at most two at a time; "held by the collar" prompts errored, "floats a little above the ground" is the working wording to try. Always look at every cell and drop bad frames with `use`. The 'Download full size' button saves to Downloads as Gemini_Generated_Image_*.jpg: pick the file that is new after the click, not the newest by name.

## Volt / Nyx redesign (2026-11-24)
Owner chose Volt option D (long low pigtails with glowing teal ribbons, brown techwear school uniform with teal accents, pleated skirt, dark knee socks, amber-brown eyes). Options image: `art-src/ai/volt-options-abcd.png`. Goal: every character (Shard, Volt, Nyx) gets Illustrated, Smooth and Pixel (Smooth/Pixel baked from the Illustrated art; Pixel more detailed).
Next prompt to send (Gemini hit its image limit, resets Nov 24 12:47 PM; do not upgrade):
```
Generate an image: Character sheet of option D only, the same character (long low pigtails with glowing teal ribbons, brown techwear school uniform with teal accents, pleated skirt, dark knee socks, amber-brown eyes). Full body, front view and 3/4 view side by side, calm neutral standing pose with arms relaxed at her sides, facing the viewer, identical scale. Soft anime style, clean dark outline, gentle cel shading with two tones per color, light from the upper left, painterly not glossy. Flat solid magenta (#FF00FF) background, no text, no watermark, no props.
```
Attach the options image in a new chat if the result drifts from D.
