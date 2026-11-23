# Phase 19 — Notes and todos → Claude session

**Goal:** turn a note or todo into work with one click: start a Claude session from it, or copy it to paste yourself.
Picks up the "Ask Claude" action deferred in phase 12.

## Tasks
- "Start session" button on a project note, a todo item and a multi-select of todos: opens a new tab in that project
  with the text as the first prompt (current default model + permission mode; the user can edit before sending)
- "Copy" button next to it: copies the text (todos as a `- [ ]` list) through a preload clipboard call, small "copied" toast
- Global scratch list on Home: "Start session" asks which project first (reuse the palette project picker)
- Optional: when a session started from a todo finishes, offer "mark todo done"

## Files touched
`src/renderer/src/hud/` (notes/todo panels), `src/shared/ipc.ts`, `src/preload/`, `src/main/` (clipboard, session open)

## Done check
- [x] Note, single todo and selected todos each open a prefilled session in the right project
- [x] Copy puts the expected text on the clipboard
- [x] Scratch list asks for a project first
- [x] Vitest for the prompt/clipboard text builders; typecheck; live check in the dev app (over CDP)
