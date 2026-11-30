import { useCallback, useEffect, useState } from 'react'
import { emptyChat, reduceChat, withHistory, type ChatState } from '../chat/chatState'
import { moveItem } from '@shared/projects/sessionOrg'
import type { WorktreeRef } from '@shared/git/worktree'

export interface TabInfo {
  tabId: string
  name: string
  /** The project folder, also for worktree sessions. */
  path: string
  /** Set when the session works in its own worktree. */
  worktree?: WorktreeRef
  /** Text prefilled in the composer when the tab opened (not sent). */
  draft?: string
}

export interface Sessions {
  tabs: TabInfo[]
  chats: Record<string, ChatState>
  /** null = the Home view. */
  active: string | null
  setActive: (id: string | null) => void
  /** `draft` prefills the composer; the user edits and sends it. */
  open: (project: { name: string; path: string }, resumeSessionId?: string, draft?: string, newBranch?: boolean) => Promise<void>
  /** Same as `open`, but resolves with the new tab id. */
  openTab: (project: { name: string; path: string }, resumeSessionId?: string, draft?: string, newBranch?: boolean) => Promise<string>
  close: (tabId: string) => void
  /** Reorder: put `tabId` at `index` (drag and drop, Alt+arrows). Lives only as long as the tabs do. */
  move: (tabId: string, index: number) => void
}

/** All open Claude tabs. One subscription for every tab, so events that beat `open()`'s reply are not lost. */
export function useSessions(): Sessions {
  const [tabs, setTabs] = useState<TabInfo[]>([])
  const [chats, setChats] = useState<Record<string, ChatState>>({})
  const [active, setActive] = useState<string | null>(null)

  useEffect(
    () =>
      window.hub.sessions.onEvent(({ tabId, ...body }) =>
        setChats((c) => ({ ...c, [tabId]: reduceChat(c[tabId] ?? emptyChat(), body) }))
      ),
    []
  )

  const openTab = useCallback<Sessions['openTab']>(async (project, resumeSessionId, draft, newBranch) => {
    const { tabId, history, worktree } = await window.hub.sessions.open({ path: project.path, resumeSessionId, newBranch })
    setChats((c) => ({ ...c, [tabId]: withHistory(c[tabId] ?? emptyChat(), history) }))
    setTabs((t) => [...t, { tabId, name: project.name, path: project.path, worktree, draft }])
    setActive(tabId)
    return tabId
  }, [])

  const open = useCallback<Sessions['open']>(async (project, resumeSessionId, draft, newBranch) => {
    await openTab(project, resumeSessionId, draft, newBranch)
  }, [openTab])

  const close = useCallback((tabId: string) => {
    void window.hub.sessions.close(tabId)
    setTabs((t) => t.filter((x) => x.tabId !== tabId))
    setChats((c) => {
      const { [tabId]: _gone, ...rest } = c
      return rest
    })
    setActive((a) => (a === tabId ? null : a))
  }, [])

  const move = useCallback((tabId: string, index: number) => setTabs((t) => moveItem(t, (x) => x.tabId === tabId, index)), [])

  return { tabs, chats, active, setActive, open, openTab, close, move }
}
