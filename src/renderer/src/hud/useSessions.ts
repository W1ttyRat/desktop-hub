import { useCallback, useEffect, useState } from 'react'
import { emptyChat, reduceChat, withHistory, type ChatState } from './chatState'

export interface TabInfo {
  tabId: string
  name: string
  path: string
}

export interface Sessions {
  tabs: TabInfo[]
  chats: Record<string, ChatState>
  /** null = the Home view. */
  active: string | null
  setActive: (id: string | null) => void
  open: (project: { name: string; path: string }, resumeSessionId?: string) => Promise<void>
  /** Same as `open`, but resolves with the new tab id. */
  openTab: (project: { name: string; path: string }, resumeSessionId?: string) => Promise<string>
  close: (tabId: string) => void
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

  const openTab = useCallback<Sessions['openTab']>(async (project, resumeSessionId) => {
    const { tabId, history } = await window.hub.sessions.open({ path: project.path, resumeSessionId })
    setChats((c) => ({ ...c, [tabId]: withHistory(c[tabId] ?? emptyChat(), history) }))
    setTabs((t) => [...t, { tabId, name: project.name, path: project.path }])
    setActive(tabId)
    return tabId
  }, [])

  const open = useCallback<Sessions['open']>(async (project, resumeSessionId) => {
    await openTab(project, resumeSessionId)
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

  return { tabs, chats, active, setActive, open, openTab, close }
}
