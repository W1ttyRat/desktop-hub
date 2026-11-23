# Phase 28 — Notifications to the phone

**Goal:** optionally forward chosen hub alerts (session done / waiting for permission / failed, script results,
routine and attention reports) to the user's phone. (Source: user notes, 2026-11-23.)

## Tasks
- **Research first, record in DECISIONS:** options — (a) a Claude/Anthropic mobile or remote-control channel if one
  exists for SDK sessions, (b) ntfy.sh (self-hostable push, simple HTTPS POST), (c) Pushover, (d) Telegram bot,
  (e) email via SMTP. Pick one default + keep a small `PhoneSink` interface so others can be added.
- **Settings on Home → Notifications:** master off by default, per-event switches (reuse phase 15 events), quiet
  hours, "send test", minimum gap, a "only when HUD is not focused / PC idle" option.
- **Secrets:** topic/token stored in `safeStorage`, never logged or sent over IPC back to the renderer.
- **Privacy:** payload is short text only (project name + event); a switch to hide project names; no file contents.
- **Failure handling:** retry with backoff, show last send result, never block the TaskTracker.

## Files touched
`src/main/` (new `phone/` sink + settings), `src/shared/` (IPC types), `src/renderer/src/hud/` (settings UI), `docs/DECISIONS.md`

## Done check
- [ ] Test notification arrives on the phone (not run live: needs a phone + topic)
- [x] A session finishing/needing permission sends once (no duplicates), respects switches and quiet hours (Vitest)
- [x] Token never appears in logs/IPC; Vitest for sink formatting, throttling, quiet hours; typecheck
