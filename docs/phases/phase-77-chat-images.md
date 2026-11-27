# Phase 77: Images in chat

Goal: paste or drop screenshots into a session message.

## Tasks
- [ ] Paste (Ctrl+V) and drag-drop images (png, jpg, gif, webp) into the chat box; thumbnails with remove; size limit
      and downscale of large images
- [ ] Send as image content blocks in the SDK user message; show them in the chat history
- [ ] Image data goes through typed IPC as bytes, never as file paths from the renderer

## Files
`src/renderer/src/hud/Chat.tsx`, `chatState.ts`, `src/main/claude/sessionManager.ts`, `src/shared/ipc.ts`

## Done check
- [ ] A pasted screenshot is described correctly by Claude; dropped files work too
- [ ] typecheck and tests green; docs updated
