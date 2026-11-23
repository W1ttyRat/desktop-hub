# Phase 22 — Usage list

**Goal:** see where tokens and cost go, per project and over time.

## Tasks
- Persist each session's final usage (cost, input/output/cache tokens, model, date, project) from the SDK result
  messages into a small usage store (userData `usage.json`)
- Usage page: totals per project, per day/week, per model; simple bar chart; sortable list of sessions
- Project page: small "this week" figure linking to the usage page
- Include one-shot calls (persona lines, briefing summary) under their own "hub" row
- Clear / export to CSV

## Files touched
`src/main/claude/` (record usage), `src/main/store/`, `src/shared/`, `src/renderer/src/hud/`

## Done check
- [x] A live session's cost shows up in the list and matches the tab's cost
- [x] Day/week/project/model grouping correct
- [x] Vitest for aggregation; typecheck; live check in the dev app
