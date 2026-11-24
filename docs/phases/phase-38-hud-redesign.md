# Phase 38 — HUD redesign (Jarvis structure, cyberpunk accents)

## Goal
The chrome around the mascot gets the same futuristic feel as the mascot: a quiet cold-steel HUD with one amber signal,
a real chamfered panel edge, a type system, a boot sequence on every launch, and a taller prompt box.
Mockups (approved by the owner 2026-11-24, palette changed once after "looks like AI slop"):
https://claude.ai/artifact/Qoxqcu8zVqmEonoif7Vfni (boards: Home, Chat, Details). The mockup source is not in the repo;
the tokens and rules below are the spec.

## Design rules (keep these when in doubt)
- **Each colour has one job.** Steel = structure/linework. Amber = signal (where you are, what needs your eyes; the ONLY
  glowing thing besides status lights). Ice = running. Red = failed. No gradient washes, no glow on every border.
- **Sentence case labels.** No tracked all-caps eyebrows, no `01 /` numbering (the content is not a sequence), no
  `SYS-03` tags. Mono is for real data only (paths, cost, diffs, tool names), never for decorative labels.
- **Motion budget:** boot sequence on every launch, alert glitch on permission/failure, hover/focus feedback. Nothing
  animates while idle (the roaming mascot and pet already use the CPU budget).
- **Spend boldness in one place:** the chamfered frame + signal edge. Everything else stays quiet.

## Tokens (replace the three theme sets in `theme/themes.css`)
| token | Steel / Amber (default) | Oxide / Bone | Phosphor / Lime |
|---|---|---|---|
| `--bg` | `#070b12` | `#0d0907` | `#050c09` |
| `--panel` (opaque) | `#0c141f` | `#17100d` | `#09140f` |
| `--panel2` | `#132030` | `#221712` | `#0f1f17` |
| `--primary` (structure) | `#7fb2d6` | `#d4623f` | `#5fbf8a` |
| `--secondary` (signal) | `#ffb454` | `#f4ead8` | `#e6f26b` |
| `--run` (running) | `#c4e8ff` | `#f4ead8` | `#c9f5dc` |
| `--warn` | `#ffb454` | `#ffcf4d` | `#e6f26b` |
| `--danger` | `#ff5a5f` | `#ff4d4d` | `#ff6b5e` |
| `--text` | `#dfe8f1` | `#efe4d6` | `#dff2e6` |
| `--text-dim` | `#93a3b5` | `#a8998a` | `#8fa89a` |
- Also `--edge: color-mix(in srgb, var(--primary) 40%, transparent)` and `--ok-diff: #7ee0a0` (diff additions only).
- Theme ids: rename `violet-mint`, `amber-ice`, `crimson-white` to `steel-amber`, `oxide-bone`, `phosphor-lime` in
  `ThemeId`/`THEMES` (`shared/ipc`) and **migrate the stored value** (old id to nearest new one: violet-mint to
  steel-amber, amber-ice to oxide-bone, crimson-white to phosphor-lime). Update `THEME_LABELS`, swatches, and everything
  that recolors the mascot per theme (`mascot/` recolor masks/palettes read the theme: check them).
- Per-theme personality (CSS vars, not forks): `--c` chamfer size (steel 14px, oxide 7px, phosphor 22px), scanline
  opacity (steel 0, oxide 0.018, phosphor 0.012), reveal speed.
- All text pairs must be 4.5:1 or better on `--panel`; no status meaning by hue alone (dot + word).

## Type (bundle locally: CSP is `font-src 'self'`; no CDN)
- Chakra Petch (400/500/600/700): brand, titles, tabs, buttons, big numbers.
- IBM Plex Sans (400/500): chat prose and long text.
- JetBrains Mono (400/500): paths, cost, diffs, tool names, terminal chrome.
- Self-host as `.woff2` under `src/renderer/src/theme/fonts/` with `@font-face` (latin subset, `font-display: swap`).
- Minimum text size 12px (19 spots use 10 to 11.5px today: tags, task state, chart axes).

## Steps (one session each; start each in a NEW session)

### 38a Foundation (do first; includes the prompt box)
- [x] Fonts + `@font-face`, type roles as CSS vars (`--font-display`, `--font-body`, `--font-mono`).
- [x] New theme tokens + theme-id rename + stored-value migration + mascot recolor check (Vitest for the migration).
- [x] Semantic tokens in use everywhere: replace the ~25 hardcoded hex values in `hud.css` (`#ffb000` x6, `#40dc82`,
      `#f5b942`, `#ff6b6b`, `#ff4d6d`, `#101010`...) and the undefined `--warn`, `--accent`, `--tone` fallbacks.
- [x] `<Frame>` component (`hud/Frame.tsx`) + `.frame` CSS: outer shape in `--edge`, inner shape inset 1px, both with the
      same chamfer polygon (inner offset `calc(var(--c) - .41px)`), `live` variant draws the signal edge (84px x 2px, amber,
      top-left), `flip` variant mirrors the chamfer. Replace `.panel`'s `clip-path + border` (this cuts the border on the
      diagonal) and use it for panel-grid items, project cards, palette, tasks drawer, toasts. Reference CSS: the mockup's
      `.frame` rules.
- [x] Title bar: SVG icons for minimize/maximize/close and the brand mark (replace the Unicode `─ ▢ ✕ ◆`); theme swatches
      updated; remove the title bar gradient wash; glow only on status lights + signal edge.
- [x] **Prompt box (owner request):** `Chat.tsx` sets `rows={2}` (up to 8 for a pre-filled draft). Change to: 5 rows at
      rest (about 132px), auto-grows with content up to 12 rows then scrolls, drag the top edge to resize, remembered
      (`localStorage` key `chat.composerHeight`, clamp 3..20 rows). Keep the pre-filled-draft rule but make it respect the
      new minimum. Keep Enter sends / Shift+Enter newline. Ensure the transcript still gets the remaining height and
      scroll position stays pinned when the box grows. Vitest for the row calculation.
- [x] Focus: every `outline: none` (8 today) gets a `:focus-visible` replacement (2px signal outline).

### 38b Chat view
- [x] Status strip above the transcript: model, mode, cost (mono), context meter, state with status light. Reuse data the
      tab already has; do not add new IPC unless context % is missing (then derive from usage already in `chatState`).
- [x] Claude replies: left rail (2px gradient `--primary` to transparent); user messages in a small flipped `Frame`.
- [x] Tool calls as readouts: tool name in mono + target + diff counts (`+n` in `--ok-diff`, `-n` in `--danger`).
- [x] Permission panel (`PermissionPanel.tsx`) framed as an authorization prompt: `Frame live`, command in a mono block,
      buttons Allow once / Always allow / Deny (existing actions; copy only).
- [x] Composer as a command line: `>` prompt glyph in the signal colour, blinking caret is the browser's own (do not fake a
      second caret), footer row "Enter sends, Shift+Enter adds a line", line count, Send/Stop.
- [x] Tabs restyled: active tab has a 2px signal top bar; status light per tab already exists, keep it.
- [x] **Session switcher inside a session (owner request).** Today, starting another session in the same project means
      Home, click the project, then "new session". Add, without leaving the chat:
  - A **Sessions** button at the left of the chat status strip (list icon + count of this project's open tabs) that opens a
    popover (`Frame`, anchored under the strip, Esc/click-outside closes, focus moves in and returns to the button,
    `aria-expanded`, `role="dialog"`). Header: the project name. First control, focused: **New session** (primary).
    Then a search box, then **Open now** (this project's other open tabs: click switches, status light shown), then
    **Past sessions** (the same `SessionIndexEntry` data the project page lists: title, relative time, pinned first via
    `arrangeSessions` / `searchSessions` from `shared/sessionOrg`; click resumes with `sessions.open(project, sessionId)`).
    A past session that is already open in a tab switches to that tab instead of opening a duplicate.
  - Keep it compact: no rename/group/drag-reorder here (those stay on the project page). Show custom names from the org.
  - A **"+" button at the end of the session tabs** = new session in the active tab's project; when the active page is Home
    or a project-less browser tab it opens the existing `ProjectPicker` first.
  - Shortcuts: Ctrl+N new session in the current project, Ctrl+J toggles the switcher (check both against the existing
    palette/global hotkeys first; pick others if they clash). Add "New session in <project>" and "Sessions in <project>" to
    the Ctrl+K palette.
  - No new IPC expected: `useSessions` already has `open(project, resumeSessionId)` / `openTab`, and the past-session index is
    already read for the project page. Vitest for the list assembly (open tabs vs past, de-dup, search, pinned order).

### 38c Home, motion, overlays
- [x] Home header band (`Frame live`): greeting, "2 sessions are running. 1 is waiting for your permission.", readouts
      (link state, spent today, tasks this week, clock). Data already exists (tasks tracker, usage, stats); no new IPC.
- [x] Project cards: status light + state chip (Running / Needs you / Idle N days), branch + changed-files chips, 7-day
      activity sparkline (reuse `charts/Sparkline` and `stats`), actions Open session / Page.
- [x] Right column on Home: mascot panel with the ring motif behind Shard, speech line with action buttons; "Needs your
      attention" list from the existing report.
- [x] **Boot sequence on every launch** (~0.9s, once per window open, not on `--startup` tray launch, not for pet/quick
      windows): 0.0s grid draws in, 0.3s panel edges trace themselves, 0.6s content fades in under a scan line, 0.9s
      "Link established" + signal edge lights. Animate only `opacity`/`transform`/`clip-path`. Reduced motion: skip and show
      ready at once. One `data-motion="calm|full"` attribute on `<html>`, forced `calm` by `prefers-reduced-motion`; the
      existing roam/zap "calm" setting can feed it.
- [x] Alert glitch: reuse the glitch engine for permission requests and task failures, ~250ms colour-split on the panel
      edge, rate-limited by the existing `ReactionGate` cooldown.
- [x] Command palette: centred prompt with a signal top edge and type chips on results (project, session, command);
      tasks drawer slides in with stepped (not smooth) reveal; toasts use `Frame`.
- [x] Per-theme personality vars wired (chamfer size, scanline opacity, reveal speed).

## Files likely touched
`src/renderer/src/theme/{themes.css,themes.ts,fonts/}`, `hud/hud.css`, `hud/{TitleBar,Chat,Tabs,PermissionPanel,HudHome,
ProjectGridCard,PanelGrid,CommandPalette,TasksDrawer,HomeNav}.tsx`, new `hud/Frame.tsx`, new `hud/BootSequence.tsx`,
`src/shared/ipc.ts` (ThemeId), `src/main/store/` (theme migration), `src/renderer/src/mascot/` (theme recolor lookups),
`electron.vite` config only if font assets need a loader entry.

## Do not
- No remote fonts or CDN. No `any` across IPC. No new always-on animation. No emoji icons. Do not touch the mascot art.
- Do not rename theme ids without the migration (a stored old id must still load).

## Done check
Typecheck + tests + `electron-vite build` green. By eye in the running app, in all 3 themes: panel diagonals show a border;
title bar has SVG icons; fonts load with CSP intact (no console errors); boot sequence plays on a normal launch and not on
`--startup` or with reduced motion; the prompt box is 5 rows at rest, grows to 12, resizes by drag and remembers the height;
permission and failure alerts glitch once; from inside a chat you can open the Sessions popover, start a new session in the same project, resume a past one and switch to an open one without going Home, by mouse and keyboard; keyboard focus is visible everywhere; CPU idle is unchanged in Task Manager
(nothing animates while idle).
