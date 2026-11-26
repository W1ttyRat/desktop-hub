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
See "Art checklist" in `live2d-pet-workflow.md` for size and the separate part images.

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
