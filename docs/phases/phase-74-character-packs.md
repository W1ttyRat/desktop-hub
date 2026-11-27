# Phase 74: Character packs

Goal: add a new mascot without code changes.

## Tasks
- [ ] Pack format: a folder or `.zip` with `character.json` (name, persona, voice, motion and expression mapping,
      signature effect from a fixed list) plus the Live2D model files
- [ ] Import from the Mascot page (drop a zip or pick a folder); validate the manifest and files, show errors plainly;
      packs live in the app's user data folder
- [ ] Export the built-in characters as packs (doubles as examples); remove a pack
- [ ] Packs contain no code

## Files
`src/shared/mascot.ts`, `src/renderer/src/mascot/live2d/loadModel.ts`, `src/renderer/src/mascot/page/`,
new `src/main/packs/`, `src/shared/ipc.ts`, `docs/live2d-pet-workflow.md`

## Done check
- [ ] Export Volt, delete nothing, import the copy under a new name: it works as pet and mascot
- [ ] typecheck and tests green; docs updated
