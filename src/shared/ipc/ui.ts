// IPC: Window, theme, appearance, layout and clipboard contracts.
import type { Appearance } from '../ui/appearance'
import type { Layout, LayoutPreset } from '../ui/layout'
import type { ShellPrefs } from '../ui/shell'

export const THEMES = ['steel-amber', 'oxide-bone', 'phosphor-lime'] as const
export type ThemeId = (typeof THEMES)[number]

/** Part of `window.hub`; see HubApi in ./index. */
export interface UiApi {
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
  firstRun: {
    /** True once the first-run setup was finished or skipped (always true for installs from before it). */
    isDone(): Promise<boolean>
    setDone(done: boolean): Promise<void>
  }
  appearance: {
    get(): Promise<Appearance>
    /** Main clamps the value, zooms the HUD and returns what was stored. */
    set(next: Appearance): Promise<Appearance>
    reset(): Promise<Appearance>
    /** Also fires for the zoom shortcuts, which main handles. */
    onChanged(cb: (a: Appearance) => void): () => void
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
}

export const uiChannels = {
  winMinimize: 'win:minimize',
  winToggleMax: 'win:toggle-max',
  winClose: 'win:close',
  themeGet: 'theme:get',
  themeSet: 'theme:set',
  firstRunGet: 'first-run:get',
  firstRunSet: 'first-run:set',
  appearanceGet: 'appearance:get',
  appearanceSet: 'appearance:set',
  appearanceReset: 'appearance:reset',
  appearanceChanged: 'appearance:changed',
  clipboardWrite: 'clipboard:write',
  layoutGet: 'layout:get',
  layoutSet: 'layout:set',
  layoutReset: 'layout:reset',
  layoutPresets: 'layout:presets',
  layoutSavePreset: 'layout:save-preset',
  layoutDeletePreset: 'layout:delete-preset',
  shellGet: 'shell:get',
  shellSet: 'shell:set',
  shellReset: 'shell:reset',
  shellWasReset: 'shell:was-reset'
} as const
