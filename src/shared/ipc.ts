import type { PetDisplay, PetOptions } from './petOptions'
import type { Appearance } from './appearance'
import type { ProjectActivity, ProjectListSettings } from './projectList'
import type { NoteDoc } from './notes'
import type { SessionOrg } from './sessionOrg'
import type { Layout, LayoutPreset } from './layout'
import type { ShellPrefs } from './shell'
// IPC contracts shared by main, preload and renderer. Keep every channel typed here.
import type { MascotInputs } from './mascot'
import type { BreakAction, BreakState } from './breaks'
import type { TestAnim } from './testAnim'
import type { MoveStyle } from './zap'
import type { CompanionSettings } from './desktop'
import type { MediaKind } from './media'
import type { Pose } from './pose'
import type { PersonaEvent } from './persona'
import type { VoiceEvent, VoiceCharacter, DownloadId } from './voice'
import type { MicLight, SpeechEngine } from './speech'
import type { VoiceModelStatus } from './neuralSpeech'
import type { HotkeySettings, HotkeyState, QuickPromptRequest } from './hotkey'
import type { PhoneSettings, PhoneState } from './phone'
import type { NotifySettings, Task } from './tasks'
import type { OutsideSettings, OutsideState } from './outside'
import type { Briefing, RoutineSettings, RoutinesState } from './routines'
import type { UsageEntry } from './usage'
import type { LimitsView } from './limits'
import type { StatKind, StatsData, StatsRequest } from './stats'
import type { GitAction, GitActionResult, GitBranch, GitLogEntry, GitMessageResult, GitStash, GitStatus } from './git'
import type { WorktreeRef, WorktreesInfo } from './worktree'
import type { Report, ReportSettings, ReportState } from './report'
import type { PcNotifySettings, PcNotifySource, PcNotifyState } from './pcnotify'
import type { BrowserAction, BrowserBounds, BrowserState } from './browser'
import type { SavedCommand, TermEvent, TermOpenResult, TermRun } from './terminal'

export const THEMES = ['steel-amber', 'oxide-bone', 'phosphor-lime'] as const
export type ThemeId = (typeof THEMES)[number]

/** 'api-key' = mode (a); 'local-login' = mode (b), only exists when ALLOW_LOCAL_LOGIN is on. */
export type AuthMode = 'api-key' | 'local-login'

export interface AuthState {
  mode: AuthMode | null
  hasKey: boolean
  localLoginAvailable: boolean
  localLoginWarningAcked: boolean
}

export type AuthChoice =
  | { mode: 'api-key'; apiKey: string }
  | { mode: 'local-login'; acknowledgeWarning: true }

export interface PingResult {
  ok: boolean
  text: string
  error?: string
}

export type ProjectSource = 'documents' | 'manual'

/** One project folder card. `path` is the identity key. */
export interface Project {
  path: string
  name: string
  source: ProjectSource
  /** Manual folder that no longer exists on disk. */
  missing: boolean
  pinned: boolean
  hidden: boolean
  /** null until git was read once; the list arrives first and activity follows as an update. */
  activity: ProjectActivity | null
}

/** Read-only git state of a project folder. */
export interface GitInfo {
  isRepo: boolean
  /** null = detached HEAD or not a repo. */
  branch: string | null
  /** Changed + untracked paths. */
  dirtyCount: number
  ahead: number
  behind: number
  lastCommit: { hash: string; subject: string; time: number } | null
}

/** One resumable session in the hub's own index (the SDK keeps the transcript itself). */
export interface SessionIndexEntry {
  sessionId: string
  cwd: string
  /** First prompt cut to 60 chars (the default display name). */
  title: string
  /** First prompt up to 2000 chars, for search (absent on entries older than phase 20). */
  firstPrompt?: string
  lastUsed: number
  /** Set when the session runs in its own git worktree; `cwd` stays the project folder. */
  worktree?: WorktreeRef
}

export interface SessionCommand {
  name: string
  description: string
  argumentHint: string
}

export interface SessionModel {
  value: string
  displayName: string
}

export type SessionStatus = 'starting' | 'idle' | 'running' | 'error' | 'closed'

/** Same names as the SDK's `PermissionMode` (verified in sdk.d.ts). */
export const PERMISSION_MODE_IDS = ['default', 'acceptEdits', 'plan', 'auto', 'dontAsk', 'bypassPermissions'] as const
export type PermissionModeId = (typeof PERMISSION_MODE_IDS)[number]

export type PermissionDecision = 'allow' | 'deny' | 'always'

/** Everything the renderer needs to draw a transcript; deliberately not the raw SDK message shape. */
export type SessionEventBody =
  | { kind: 'status'; status: SessionStatus; error?: string }
  /** Process is up (control handshake done): commands and models are known. */
  | { kind: 'ready'; commands: SessionCommand[]; models: SessionModel[] }
  /** The CLI's system init; with streaming input it only arrives once the first message is sent. */
  | { kind: 'init'; sessionId: string; model: string }
  | { kind: 'user'; id: string; text: string }
  | { kind: 'text'; id: string; text: string }
  | { kind: 'tool_use'; id: string; name: string; input: string }
  | { kind: 'tool_result'; id: string; text: string; isError: boolean }
  | { kind: 'result'; costUsd: number; isError: boolean; error?: string }
  | { kind: 'notice'; text: string }
  | { kind: 'mode'; mode: PermissionModeId }
  /** Claude wants to use a tool and the mode says to ask. Answer with `sessions.respondPermission`. */
  | {
      kind: 'permission_request'
      requestId: string
      toolName: string
      /** Pretty-printed tool input (truncated). */
      input: string
      title?: string
      reason?: string
      /** False when no safe always-allow rule can be derived. */
      canAlwaysAllow: boolean
    }
  | { kind: 'permission_resolved'; requestId: string }

export type SessionEvent = SessionEventBody & { tabId: string }

export interface OpenSessionRequest {
  /** Project folder; must be one the scanner lists. */
  path: string
  /** Resume this session id (same cwd). */
  resumeSessionId?: string
  /** New session on a new branch in its own worktree. Omitted = the saved default. Ignored when resuming. */
  newBranch?: boolean
}

export interface OpenSessionResult {
  tabId: string
  /** Prior transcript when resuming. */
  history: SessionEventBody[]
  worktree?: WorktreeRef
}

/** The API exposed on `window.hub` by the preload script. */
export interface HubApi {
  /** How this window was launched (read from its process arguments, no IPC). */
  launch: { startup: boolean }
  window: {
    minimize(): void
    toggleMaximize(): void
    close(): void
  }
  theme: {
    get(): Promise<ThemeId>
    set(theme: ThemeId): Promise<void>
  }
  appearance: {
    get(): Promise<Appearance>
    /** Main clamps the value, zooms the HUD and returns what was stored. */
    set(next: Appearance): Promise<Appearance>
    reset(): Promise<Appearance>
    /** Also fires for the zoom shortcuts, which main handles. */
    onChanged(cb: (a: Appearance) => void): () => void
  }
  auth: {
    getState(): Promise<AuthState>
    choose(choice: AuthChoice): Promise<AuthState>
    reset(): Promise<AuthState>
    /** One-shot test call to Claude with the current auth mode. */
    ping(): Promise<PingResult>
  }
  projects: {
    list(): Promise<Project[]>
    /** Opens a native folder picker in main; resolves to the new list (unchanged if cancelled). */
    addManual(): Promise<Project[]>
    removeManual(path: string): Promise<Project[]>
    setPinned(path: string, pinned: boolean): Promise<Project[]>
    setHidden(path: string, hidden: boolean): Promise<Project[]>
    /** Read-only git branch / dirty state for a listed project. */
    gitInfo(path: string): Promise<GitInfo>
    /** Saved sort, filters, inactive threshold and manual order; the list arrives already ordered by them. */
    listSettings(): Promise<ProjectListSettings>
    setListSettings(settings: ProjectListSettings): Promise<ProjectListSettings>
    /** Fires when the folder watcher sees a change. Returns an unsubscribe function. */
    onChanged(cb: (projects: Project[]) => void): () => void
  }
  pet: {
    /** HUD → pet: mirror the mascot inputs (main relays them to the pet window). */
    pushInputs(inputs: MascotInputs): void
    /** Pet side: receive mirrored inputs. */
    onInputs(cb: (inputs: MascotInputs) => void): () => void
    /** Pet side: fires each time the pet is shown (re-read the theme). */
    onShown(cb: () => void): () => void
    /** Pet side: true while the pointer is over the mascot (window takes mouse), false = click-through. */
    setInteractive(on: boolean): void
    dragStart(): void
    dragMove(): void
    dragEnd(): void
    /** A click without drag: restore the HUD. */
    click(): void
    /** Pet side (phase 72): the head was stroked. */
    pat(): void
    /** HUD side (phase 72): the pet was patted. */
    onPatted(cb: () => void): () => void
    /** HUD side (phase 24): gaze from the global cursor while the pet is visible; null = tracking stopped. */
    onCursor(cb: (g: { x: number; y: number; dist: number } | null) => void): () => void
    /** HUD side: the pet was clicked (the HUD is about to come back). */
    onClicked(cb: () => void): () => void
    /** HUD → pet (phase 27): the "roam" toggle, so the pet only strolls along the desktop edge while it is on. */
    setRoam(on: boolean): void
    /** Pet side: receive the roam toggle. */
    onRoam(cb: (on: boolean) => void): () => void
    /** Pet side: ask main for a short stroll along the desktop edge. */
    walk(): void
    /** Pet side: stroll progress; `dir` is the walking direction. */
    onWalking(cb: (w: { moving: boolean; dir: 1 | -1 }) => void): () => void
    /** HUD → pet (phase 30): movement style + calm switch; main stores them and zaps (or walks) the stroll accordingly. */
    setMove(m: { style: MoveStyle; calm: boolean }): void
    /** Pet side: a zap beat to play. `out`/`in` last `ms`; `end` means the zap is over (hit area back on). */
    onZap(cb: (z: { phase: 'out' | 'in' | 'end'; ms: number; calm: boolean }) => void): () => void
    /** HUD → pet (phase 34): perch / nap / video / music settings; main owns the behaviour. */
    setCompanion(c: CompanionSettings): void
    /** HUD side (phase 63): what the in-app mascot reacts to (already filtered by the toggles and calm mode). */
    onMedia(cb: (kind: MediaKind) => void): () => void
    /** HUD → pet (phase 58): opacity, lock, monitor, stroll and always-on-top. */
    setOptions(o: PetOptions): void
    /** HUD side (phase 58): the monitors the pet can be tied to. */
    displays(): Promise<PetDisplay[]>
    /** HUD → pet (phase 60): show the pet and force a test animation; null = back to normal. */
    test(anim: TestAnim | null): void
    /** Pet side (phase 60): the forced test animation; it beats every other pose. */
    onTest(cb: (anim: TestAnim | null) => void): () => void
    /** HUD → pet (phase 62): the break offer / countdown. Main also times its end, as a minimized HUD's timers are slowed. */
    setBreak(state: BreakState): void
    /** Pet side (phase 62): the break state to show. */
    onBreakState(cb: (state: BreakState) => void): () => void
    /** Pet side (phase 62): a button on the pet's break card. */
    breakAction(action: BreakAction): void
    /** HUD side (phase 62): a button pressed on the pet, or `alarm` when the countdown has run out. */
    onBreakEvent(cb: (e: BreakAction | 'alarm') => void): () => void
    /** Pet side (phase 34): main forces a body pose (perch, dangle, tossed, land, laydown, dance, arrive, leave); null = normal. */
    onPose(cb: (p: { pose: Pose | null; facing: 1 | -1 | null }) => void): () => void
  }
  persona: {
    /** One fresh line from Claude for `event`, or null (failure/timeout/not signed in): use the bank then. */
    freshLine(event: PersonaEvent, bond: number): Promise<string | null>
  }
  voice: {
    /** Start the voice engine early (hover the mic) so the first press is not slow. */
    warm(): Promise<void>
    /** `parakeet` once its model is installed: record in the renderer and call `transcribe`. */
    engine(): Promise<SpeechEngine>
    /** Windows recognition: main opens the microphone; rejects with a readable message when unavailable. */
    startListening(): Promise<void>
    /** Windows recognition: closes the microphone and resolves with what was heard ('' = nothing). */
    stopListening(): Promise<string>
    /** Parakeet: one utterance of 16 kHz mono audio ('' = nothing heard). The audio is not stored. */
    transcribe(samples: Float32Array): Promise<string>
    /** Loads the wake-word spotter for "Hey <character>"; then feed it with `wakeAudio` and watch for `wake`. */
    wakeStart(character: VoiceCharacter): Promise<void>
    wakeAudio(samples: Float32Array): void
    wakeStop(): Promise<void>
    /** Says whether the microphone is open, for the pet's light. */
    setMicLight(light: MicLight): void
    micLight(): Promise<MicLight>
    /** Speak `text` aloud (replaces anything being spoken); events follow on `onEvent`. */
    /** `character` picks that mascot's voice profile (pitch / rate / voice); omitted = the default voice. */
    speak(text: string, character?: VoiceCharacter): Promise<void>
    /** The model downloads (default: the natural voices). `installModel` returns at once; progress comes as `model` events. */
    modelStatus(model?: DownloadId): Promise<VoiceModelStatus>
    installModel(model?: DownloadId): Promise<void>
    stopSpeaking(): Promise<void>
    onEvent(cb: (e: VoiceEvent) => void): () => void
  }
  notes: {
    /** `null` path = global scratch list. Stored in the hub's userData only. */
    get(path: string | null): Promise<NoteDoc>
    set(path: string | null, doc: NoteDoc): Promise<void>
  }
  sessionOrg: {
    /** Per-project names, pins, groups and order of past sessions (hub userData). */
    get(path: string): Promise<SessionOrg>
    set(path: string, org: SessionOrg): Promise<void>
  }
  layout: {
    /** Saved panel layout of a page ('projects', 'home' = dashboard, 'project'), or null for the default. */
    get(page: string): Promise<Layout | null>
    set(page: string, layout: Layout): Promise<void>
    reset(page: string): Promise<void>
    /** Named layouts of a page; each call returns the page's list. */
    presets(page: string): Promise<LayoutPreset[]>
    savePreset(page: string, name: string, layout: Layout): Promise<LayoutPreset[]>
    deletePreset(page: string, name: string): Promise<LayoutPreset[]>
  }
  shell: {
    /** Sizes, sides, collapsed areas and the Home rail (phase 56). */
    get(): Promise<ShellPrefs>
    /** Stores a sanitized copy and returns it. */
    set(next: ShellPrefs): Promise<ShellPrefs>
    /** "Reset layout": the shell and every page's panels; `onReset` fires. */
    reset(): Promise<void>
    onReset(cb: (s: ShellPrefs) => void): () => void
  }
  clipboard: {
    /** Write plain text to the system clipboard (main process; rejects over MAX_CLIP_CHARS). */
    writeText(text: string): Promise<void>
  }
  commands: {
    /** Saved commands of a project (hub userData, never the repo). */
    get(path: string): Promise<SavedCommand[]>
    set(path: string, list: SavedCommand[]): Promise<void>
  }
  terminal: {
    /** Start or re-attach: `commandId` null = the project's shell, else run that saved command. */
    open(path: string, commandId: string | null, cols: number, rows: number): Promise<TermOpenResult>
    /** Output so far of a run, or null if it never started. */
    peek(id: string): Promise<TermOpenResult | null>
    runs(): Promise<TermRun[]>
    write(id: string, data: string): void
    resize(id: string, cols: number, rows: number): void
    kill(id: string): Promise<void>
    onEvent(cb: (e: TermEvent) => void): () => void
  }
  browser: {
    /** Create (or re-attach) the browser tab `id`; optional first address. */
    open(id: string, url?: string): Promise<BrowserState>
    /** Where the tab's page area is, in window coordinates; null hides the view. */
    setBounds(id: string, bounds: BrowserBounds | null): void
    nav(id: string, action: BrowserAction): Promise<void>
    go(id: string, url: string): Promise<void>
    openExternal(id: string): Promise<void>
    close(id: string): Promise<void>
    onState(cb: (s: BrowserState) => void): () => void
  }
  quick: {
    getHotkey(): Promise<HotkeyState>
    /** Save + (re)register the global hotkey; resolves with whether the OS granted it. */
    setHotkey(s: HotkeySettings): Promise<HotkeyState>
    /** Quick window: send `text` to the project's session in the HUD, then close the window. */
    submit(req: QuickPromptRequest): Promise<void>
    /** HUD: open the quick-prompt window (same as the hotkey; works when the hotkey is off or taken). */
    open(): void
    /** Quick window: close without sending. */
    hide(): void
    /** Quick window: fires each time it is shown (reset + refocus). */
    onShown(cb: () => void): () => void
    /** HUD side: a prompt arrived from the quick window. */
    onPrompt(cb: (req: QuickPromptRequest) => void): () => void
  }
  tasks: {
    /** Every session/script task main knows about (idle sessions included; filter with `isListed`). */
    list(): Promise<Task[]>
    onChange(cb: (tasks: Task[]) => void): () => void
    /** A toast was clicked: open this task's tab or project page. */
    onFocus(cb: (f: { id: string; kind: Task['kind']; path: string }) => void): () => void
    getSettings(): Promise<NotifySettings>
    setSettings(s: NotifySettings): Promise<NotifySettings>
  }
  /** Claude sessions outside the hub (phase 70). */
  outside: {
    get(): Promise<OutsideState>
    set(s: OutsideSettings): Promise<OutsideState>
  }
  phone: {
    get(): Promise<PhoneState>
    set(s: PhoneSettings): Promise<PhoneState>
    /** Store (or clear with null) the ntfy topic. It is write-only: it never comes back. */
    setTopic(topic: string | null): Promise<PhoneState>
    /** Send a test message now; resolves with the new state (last result included). */
    test(): Promise<PhoneState>
    onState(cb: (s: PhoneState) => void): () => void
  }
  pcNotify: {
    get(): Promise<PcNotifyState>
    set(s: PcNotifySettings): Promise<PcNotifyState>
    /** A new PC notification arrived from an enabled source (no content). */
    onEvent(cb: (e: { source: PcNotifySource }) => void): () => void
    onState(cb: (s: PcNotifyState) => void): () => void
  }
  routines: {
    get(): Promise<RoutinesState>
    set(s: RoutineSettings): Promise<RoutinesState>
    /** Run the morning briefing now (counts as a run). */
    runNow(): Promise<RoutinesState>
    onState(cb: (s: RoutinesState) => void): () => void
    /** A briefing just finished (scheduled or manual); the mascot greets. */
    onBriefing(cb: (b: Briefing) => void): () => void
  }
  report: {
    get(): Promise<ReportState>
    set(s: ReportSettings): Promise<ReportState>
    /** Build the attention report now (counts as the day's run). */
    runNow(): Promise<ReportState>
    onState(cb: (s: ReportState) => void): () => void
    /** A report just finished (scheduled or manual); the mascot greets. */
    onDone(cb: (r: Report) => void): () => void
    /** The report toast was clicked: show the report page. */
    onShow(cb: () => void): () => void
  }
  git: {
    status(path: string): Promise<GitStatus>
    branches(path: string): Promise<GitBranch[]>
    log(path: string): Promise<GitLogEntry[]>
    stashes(path: string): Promise<GitStash[]>
    /** Diff text of one file (staged or working tree). */
    diff(path: string, file: string, staged: boolean): Promise<string>
    /** One write action; git's own output or error comes back as-is. */
    run(path: string, action: GitAction): Promise<GitActionResult>
    /** One-shot Claude call over the staged diff; the user edits the text before committing. */
    suggestMessage(path: string): Promise<GitMessageResult>
    /** A git action finished for this project path. */
    onChanged(cb: (path: string) => void): () => void
  }
  worktrees: {
    info(path: string): Promise<WorktreesInfo>
    setDefault(on: boolean): Promise<void>
    /** Merge the worktree's branch into its base; conflicts undo the merge and are listed in the error. */
    merge(path: string, worktree: string): Promise<GitActionResult>
    /** `force` also drops uncommitted changes (the UI asks first). */
    remove(path: string, worktree: string, force: boolean): Promise<GitActionResult>
  }
  usage: {
    /** All stored entries plus session titles (by session id) for the list. */
    get(): Promise<UsageData>
    clear(): Promise<void>
    /** Save a CSV through a save dialog; the path, or null when cancelled. */
    exportCsv(): Promise<string | null>
    onChanged(cb: () => void): () => void
  }
  limits: {
    /** Plan limits (5-hour + weekly): the last snapshot and whether a refresh can run now. */
    get(): Promise<LimitsView>
    /** Throttled to one usage call per minute; needs an open session. */
    refresh(): Promise<LimitsView>
    onChanged(cb: (v: LimitsView) => void): () => void
  }
  stats: {
    /** Aggregated series for the charts (phase 31). */
    get(req: StatsRequest): Promise<StatsData>
    /** Log a mascot interaction (only 'poke' / 'praise' are accepted from the renderer). */
    log(kind: StatKind): Promise<void>
    /** Delete the event log (usage and git stay). */
    clear(): Promise<void>
    info(): Promise<{ events: number; today: string }>
    onChanged(cb: () => void): () => void
  }
  sessions: {
    open(req: OpenSessionRequest): Promise<OpenSessionResult>
    send(tabId: string, text: string): Promise<void>
    interrupt(tabId: string): Promise<void>
    setModel(tabId: string, model: string): Promise<void>
    setPermissionMode(tabId: string, mode: PermissionModeId): Promise<void>
    respondPermission(tabId: string, requestId: string, decision: PermissionDecision): Promise<void>
    close(tabId: string): Promise<void>
    /** Has the user trusted this folder's own `.claude/` settings? New tabs load them only when true. */
    trusted(path: string): Promise<boolean>
    trust(path: string): Promise<void>
    /** Resumable sessions for one project folder, newest first. */
    list(path: string): Promise<SessionIndexEntry[]>
    onEvent(cb: (e: SessionEvent) => void): () => void
  }
}

export interface UsageData {
  entries: UsageEntry[]
  titles: Record<string, string>
}

export const IPC = {
  gitStatus: 'git:status',
  gitBranches: 'git:branches',
  gitLog: 'git:log',
  gitStashes: 'git:stashes',
  gitDiff: 'git:diff',
  gitRun: 'git:run',
  gitSuggestMessage: 'git:suggest-message',
  gitChanged: 'git:changed',
  worktreesInfo: 'worktrees:info',
  worktreesSetDefault: 'worktrees:set-default',
  worktreesMerge: 'worktrees:merge',
  worktreesRemove: 'worktrees:remove',
  usageGet: 'usage:get',
  usageClear: 'usage:clear',
  usageExport: 'usage:export',
  usageChanged: 'usage:changed',
  limitsGet: 'limits:get',
  limitsRefresh: 'limits:refresh',
  limitsChanged: 'limits:changed',
  statsGet: 'stats:get',
  statsLog: 'stats:log',
  statsClear: 'stats:clear',
  statsInfo: 'stats:info',
  statsChanged: 'stats:changed',
  winMinimize: 'win:minimize',
  winToggleMax: 'win:toggle-max',
  winClose: 'win:close',
  themeGet: 'theme:get',
  themeSet: 'theme:set',
  appearanceGet: 'appearance:get',
  appearanceSet: 'appearance:set',
  appearanceReset: 'appearance:reset',
  appearanceChanged: 'appearance:changed',
  authGetState: 'auth:get-state',
  authChoose: 'auth:choose',
  authReset: 'auth:reset',
  authPing: 'auth:ping',
  projectsList: 'projects:list',
  projectsAddManual: 'projects:add-manual',
  projectsRemoveManual: 'projects:remove-manual',
  projectsSetPinned: 'projects:set-pinned',
  projectsSetHidden: 'projects:set-hidden',
  projectsGitInfo: 'projects:git-info',
  projectsListSettings: 'projects:list-settings',
  projectsSetListSettings: 'projects:set-list-settings',
  projectsChanged: 'projects:changed',
  commandsGet: 'commands:get',
  commandsSet: 'commands:set',
  termOpen: 'term:open',
  termPeek: 'term:peek',
  termRuns: 'term:runs',
  termWrite: 'term:write',
  termResize: 'term:resize',
  termKill: 'term:kill',
  termEvent: 'term:event',
  browserOpen: 'browser:open',
  browserBounds: 'browser:bounds',
  browserNav: 'browser:nav',
  browserGo: 'browser:go',
  browserExternal: 'browser:external',
  browserClose: 'browser:close',
  browserState: 'browser:state',
  notesGet: 'notes:get',
  notesSet: 'notes:set',
  clipboardWrite: 'clipboard:write',
  sessionOrgGet: 'session-org:get',
  sessionOrgSet: 'session-org:set',
  layoutGet: 'layout:get',
  layoutSet: 'layout:set',
  layoutReset: 'layout:reset',
  layoutPresets: 'layout:presets',
  layoutSavePreset: 'layout:save-preset',
  layoutDeletePreset: 'layout:delete-preset',
  shellGet: 'shell:get',
  shellSet: 'shell:set',
  shellReset: 'shell:reset',
  shellWasReset: 'shell:was-reset',
  personaFreshLine: 'persona:fresh-line',
  petPushInputs: 'pet:push-inputs',
  petInputs: 'pet:inputs',
  petShown: 'pet:shown',
  petInteractive: 'pet:interactive',
  petDragStart: 'pet:drag-start',
  petDragMove: 'pet:drag-move',
  petDragEnd: 'pet:drag-end',
  petClick: 'pet:click',
  petCursor: 'pet:cursor',
  petClicked: 'pet:clicked',
  petPat: 'pet:pat',
  petPatted: 'pet:patted',
  petRoamFlag: 'pet:roam-flag',
  petRoam: 'pet:roam',
  petWalk: 'pet:walk',
  petWalking: 'pet:walking',
  petMove: 'pet:move',
  petZap: 'pet:zap',
  petCompanion: 'pet:companion',
  petMedia: 'pet:media',
  petOptions: 'pet:options',
  petDisplays: 'pet:displays',
  petPose: 'pet:pose',
  petTest: 'pet:test',
  petBreakState: 'pet:break-state',
  petBreakAction: 'pet:break-action',
  voiceWarm: 'voice:warm',
  voiceListenStart: 'voice:listen-start',
  voiceListenStop: 'voice:listen-stop',
  voiceEngine: 'voice:engine',
  voiceTranscribe: 'voice:transcribe',
  voiceWakeStart: 'voice:wake-start',
  voiceWakeAudio: 'voice:wake-audio',
  voiceWakeStop: 'voice:wake-stop',
  voiceMicSet: 'voice:mic-set',
  voiceMicGet: 'voice:mic-get',
  voiceSpeak: 'voice:speak',
  voiceStopSpeak: 'voice:stop-speak',
  voiceModelStatus: 'voice:model-status',
  voiceModelInstall: 'voice:model-install',
  voiceEvent: 'voice:event',
  quickGetHotkey: 'quick:get-hotkey',
  quickSetHotkey: 'quick:set-hotkey',
  quickSubmit: 'quick:submit',
  quickOpen: 'quick:open',
  quickHide: 'quick:hide',
  quickShown: 'quick:shown',
  quickPrompt: 'quick:prompt',
  pcNotifyGet: 'pcnotify:get',
  pcNotifySet: 'pcnotify:set',
  pcNotifyEvent: 'pcnotify:event',
  pcNotifyState: 'pcnotify:state',
  routinesGet: 'routines:get',
  routinesSet: 'routines:set',
  routinesRun: 'routines:run',
  routinesState: 'routines:state',
  routinesBriefing: 'routines:briefing',
  reportGet: 'report:get',
  reportSet: 'report:set',
  reportRun: 'report:run',
  reportState: 'report:state',
  reportDone: 'report:done',
  reportShow: 'report:show',
  tasksList: 'tasks:list',
  tasksChanged: 'tasks:changed',
  tasksFocus: 'tasks:focus',
  tasksGetSettings: 'tasks:get-settings',
  tasksSetSettings: 'tasks:set-settings',
  outsideGet: 'outside:get',
  outsideSet: 'outside:set',
  phoneGet: 'phone:get',
  phoneSet: 'phone:set',
  phoneSetTopic: 'phone:set-topic',
  phoneTest: 'phone:test',
  phoneState: 'phone:state',
  sessionOpen: 'session:open',
  sessionSend: 'session:send',
  sessionInterrupt: 'session:interrupt',
  sessionSetModel: 'session:set-model',
  sessionSetPermissionMode: 'session:set-permission-mode',
  sessionRespondPermission: 'session:respond-permission',
  sessionClose: 'session:close',
  sessionList: 'session:list',
  sessionTrusted: 'session:trusted',
  sessionTrust: 'session:trust',
  sessionEvent: 'session:event'
} as const
