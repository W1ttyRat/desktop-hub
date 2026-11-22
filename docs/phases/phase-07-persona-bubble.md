# Phase 7 — Persona bubble

**Goal:** playful, slightly sarcastic one-liners in a speech bubble.

## Tasks
- Local line bank per event (always works)
- Optional fresh lines: auth (a) direct `claude-haiku-5-5` call; auth (b) one-shot SDK `query()`
  (`settingSources: []`, no MCP, no tools, `maxTurns: 1`) with a short timeout, else fall back to the bank
- Rate limit

## Files touched
`src/renderer/src/mascot/SpeechBubble*`, `src/main/claude/persona.ts`, `src/shared/*`

## Done check
- [x] Bubbles appear for both auth modes and never cover the chat (mode (b) verified live in Electron; mode (a) unit-tested only, no key; bubble is in-flow in the mascot row)
