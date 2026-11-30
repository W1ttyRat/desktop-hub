// IPC: Project list, notes, session organisation, git and worktree contracts.
import type { ProjectActivity, ProjectListSettings } from '../projects/projectList'
import type { NoteDoc } from '../projects/notes'
import type { SessionOrg } from '../projects/sessionOrg'
import type { GitAction, GitActionResult, GitBranch, GitLogEntry, GitMessageResult, GitStash, GitStatus } from '../git/git'
import type { WorktreesInfo } from '../git/worktree'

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

/** Part of `window.hub`; see HubApi in ./index. */
export interface ProjectsApi {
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
}

export const projectsChannels = {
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
  projectsList: 'projects:list',
  projectsAddManual: 'projects:add-manual',
  projectsRemoveManual: 'projects:remove-manual',
  projectsSetPinned: 'projects:set-pinned',
  projectsSetHidden: 'projects:set-hidden',
  projectsGitInfo: 'projects:git-info',
  projectsListSettings: 'projects:list-settings',
  projectsSetListSettings: 'projects:set-list-settings',
  projectsChanged: 'projects:changed',
  notesGet: 'notes:get',
  notesSet: 'notes:set',
  sessionOrgGet: 'session-org:get',
  sessionOrgSet: 'session-org:set'
} as const
