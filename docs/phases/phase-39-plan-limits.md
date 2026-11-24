# Phase 39 — Plan limits (5-hour and weekly) in chat and on the Usage page

## Goal
Show how much of the claude.ai plan's **5-hour** and **weekly (7-day)** limits is used, and when each resets:
1. In every talking session (chat view): a compact readout in the status strip.
2. On the Home → Usage subpage: a full "Plan limits" panel at the top.

Do after phase 38b (the chat status strip lives there). If 38b is not done yet, add the readout to the existing chat bar and
move it when 38b lands.

## What the SDK gives us (checked in `@anthropic-ai/claude-agent-sdk` 0.3.330 typings)
- **Stream event `rate_limit_event`** (`SDKRateLimitEvent.rate_limit_info`: `status` allowed | allowed_warning | rejected,
  `rateLimitType` five_hour | seven_day | seven_day_opus | seven_day_sonnet | overage..., `utilization`, `resetsAt` epoch).
  Emitted only when the info changes, so it is partial and sparse. Stable type.
- **`query.usage_EXPERIMENTAL_MAY_CHANGE_DO_NOT_RELY_ON_THIS_API_YET({ skipBehaviors: true })`**: structured `/usage`
  data. `rate_limits.five_hour` / `seven_day` / `seven_day_opus` / `seven_day_sonnet` each `{ utilization 0-100|null,
  resets_at ISO|null }`, `model_scoped[]`, `extra_usage`, plus `subscription_type` and `rate_limits_available`.
  Needs a live `Query`. **Experimental: the shape may change or vanish in any SDK release.**
- Only for claude.ai subscription sign-in (mode b, local login). With an API key (mode a), `rate_limits_available` is false and
  `rate_limits` is null: show "Plan limits do not apply to API keys", never a fake zero.

## Design
- **Main (`src/main/limits/`)**: `LimitsService` keeps one snapshot
  `{ available, plan, fiveHour, sevenDay, models[], extra, asOf }` where each window is `{ pct, resetsAt }`.
  Pure reducers in `src/shared/limits.ts` (merge a `rate_limit_event`, map the `usage` response, format "resets in 1h 12m" /
  "resets Fri 09:00") with Vitest.
- **Refresh policy (cheap):** merge every `rate_limit_event` seen in `sessionManager`'s message loop (`for await (const m of
  tab.query)`); call the experimental `usage` once when a turn ends (`result`), when a tab becomes active, and every 5 minutes
  while the HUD is visible and a session is open. Never poll while the HUD is hidden. Skip the transcript scan
  (`skipBehaviors: true`). Throttle: at most one call per 60 s.
- **Fallback:** the experimental call is feature-detected and wrapped in try/catch. If it is missing or throws, run on
  `rate_limit_event` alone and mark the readout "partial" (show only what events gave). Log one warning, not one per poll.
- **No session open:** serve the last snapshot from `limits.json` (userData, percentages and timestamps only, nothing secret)
  with its age ("as of 14:02"). Do NOT spawn a throwaway `claude.exe` just to refresh (costly); the Usage page's Refresh button
  works when any session is open, otherwise is disabled with the reason.
- **Shared contract:** `src/shared/limits.ts` types, IPC `limits:get` (invoke) and `limits:changed` (push), exposed through the
  preload API only; typed, no `any`.
- **Never** log or send anything beyond utilization numbers and reset times. Persona one-shots do not touch limits.

## UI
- **Chat status strip (compact):** two meters side by side, e.g. `5-hour 42%, resets 22:10` and `Week 18%, resets Fri`.
  Meter fill uses steel (`--primary`); at 75% it turns amber (`--warn`) and at 90% red (`--danger`), and the number gets a
  word too ("high", "almost out") so colour is never the only signal. `role="meter"` with `aria-valuenow`, text label always
  visible. Hover/focus tooltip: exact reset time, plan name, "as of" age.
- **`rejected` status:** the strip shows "Limit reached, resets 22:10" in `--danger` and the composer shows a one-line note
  (do not disable it; the SDK decides).
- **Usage subpage (full):** new "Plan limits" panel above the charts: 5-hour and weekly bars (larger), reset countdowns,
  per-model weekly windows (`seven_day_opus`, `seven_day_sonnet`, `model_scoped[]` with the server's `display_name`),
  extra-usage credits when enabled, plan name, "as of", Refresh button. Empty states: API-key mode, signed out,
  no data yet ("Open a session to read your limits").
- Same `Frame` / tokens / sentence-case rules as phase 38.
- **Optional (ask first):** mascot remark once per window at 90%, and a tray tooltip line. Off unless the owner wants them;
  if added, go through `ReactionGate`.

## Steps (one session)
- [x] `shared/limits.ts` types + reducers + formatters + Vitest (event merge, usage mapping, null/absent windows, reset text
      across midnight/DST, thresholds).
- [x] `main/limits/` service + store (`limits.json`) + IPC + preload; hook the `sessionManager` message loop and turn end.
- [x] Chat strip readout + Usage "Plan limits" panel + empty/partial/rejected states.
- [x] Typecheck, tests, build; live check below.

## Done check
Typecheck + tests + build green. Live (mode b, a real claude.ai login): open a session and see both meters with plausible
percentages that match `/usage` in Claude Code; send a prompt and watch the numbers update after the turn; Usage page shows
the same values plus per-model rows; close all sessions and the page shows the cached snapshot with its age and a disabled
Refresh; switch to API-key mode (or a build without local login) and see the "does not apply" state. If the experimental
`usage` call is made to throw (temporary test hook), the strip still shows event-based values marked partial.

## Risks
- The `usage_EXPERIMENTAL...` method can change or disappear when the SDK is upgraded: keep the feature-detect + fallback,
  and re-check after every SDK bump.
- `rate_limit_event` alone is sparse; without the experimental call the weekly window may be empty for long stretches.
- Percentages are the account's, shared with claude.ai and Claude Code on other devices, so they can jump without any
  activity in the hub. Say "account-wide" in the tooltip.
