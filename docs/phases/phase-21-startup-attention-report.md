# Phase 21 — Start with Windows + "needs your attention" report

**Goal:** the app starts by itself when the PC is turned on, checks several sources, and shows one report of what
needs the user's attention. Builds on the phase 17 briefing.

## Tasks
- Research first, record in DECISIONS:
  - Outlook content: phase 16 only sees app id + toast id. Options: Microsoft Graph (OAuth, works with new Outlook),
    reading toast title/body from `UserNotificationListener`, or unread count only. Pick the least invasive
  - Privacy: this needs message subjects/senders, which phase 16 avoided. Keep them in memory only unless the user opts in
- Auto-start: `app.setLoginItemSettings` with a `--startup` arg; setting on Home (off by default); start hidden to tray + pet
- Run the report on the first login of the day (same catch-up rule as phase 17)
- Sources (each with its own switch): Outlook / mail, missed Windows notifications, git (phase 17 scan),
  open todos, failed scripts and sessions waiting for permission (TaskTracker), optional calendar
- Report view: one card per source, ordered by urgency, each item jumps to where it lives; toast + mascot greeting
- Optional: a Claude summary of the report on top (one-shot, user opt-in, says what data it sends)

## Files touched
`src/main/` (login item, report runner, sources), `src/main/routines/`, `src/shared/`, `src/renderer/src/hud/`

## Done check
- [ ] (by hand, installed app) Turning auto-start on registers the login item; reboot starts the app hidden in the tray
- [x] First launch of the day shows the report once; later launches do not
- [x] Every source can be switched off; with all off, no report
- [x] Real Outlook notifications appear in the report (20 counted live; a brand-new mail by hand still open)
- [x] Vitest for once-per-day logic, ranking and each source parser; typecheck
