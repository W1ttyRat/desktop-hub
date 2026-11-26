# Phase 49: Nyx Live2D art

Goal: all source art for Nyx's Live2D models, chosen by the user, before any rigging.
Existing art is not enough: `art-src/ai/nyx-sheet.jpg` (2752x1536, green background) has a halo and glitch squares on
the hair tips, which the art checklist forbids. Use it as the reference image only.

Method: `docs/mascot-ai-prompts.md` (clean sheet prompt) and the "Art checklist" in `docs/live2d-pet-workflow.md`.
Nyx stays original art. Downloading generated images needs the user's OK; image limits: wait, do not upgrade.

## Tasks
- [x] Clean standing sheet `nyx-sheet-live2d.jpg`: front and 3/4 view, figure 2000+ px tall if the generator allows,
  flat magenta background (check it against her purple outfit and hair; use green if the key eats purple), arms and
  wide sleeves clear of the body, mouth closed, no halo, glow or glitch squares
- [x] Seated art `nyx-ai-perch-live2d.jpg` on a plain ledge (for phase 52)
- [ ] Optional part images with the same framing: full face, each twin tail, body without sleeves, closed eyes, open mouth
- [x] Decide the halo: its own layer that floats in the model (recommended), or left out. Log in `docs/DECISIONS.md`
- [x] Decide the hair-tip pixel effect: painted into the hair layer or dropped
- [x] Add the Nyx prompts that worked to `docs/mascot-ai-prompts.md`; note that `art-src/` is local only (back it up)

Result (2026-11-26): front view only, no 3/4 view; both images on green. The optional part images were not made.

## Files
`art-src/ai/` (not in git), `docs/mascot-ai-prompts.md`, `docs/DECISIONS.md`

## Done check
- [x] The user approved the standing and seated art; legs, sleeves and twin tails are separable by eye
