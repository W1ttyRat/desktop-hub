import { useEffect, useState } from 'react'
import type { GitInfo } from '@shared/ipc'
import { activityPoints, idleDays, latest, type ActivityPoint } from '../home/homeBrief'
import { createLimiter } from './limiter'

export interface CardInfo {
  git: GitInfo | null
  /** Sessions + commits per day, last 7 days; null until loaded. */
  activity: ActivityPoint[] | null
  idle: number | null
}

/** One shared queue: a Home with many projects asks git/stats three at a time, not all at once. */
const limit = createLimiter(3)

/** Branch, changes, 7-day activity and idle days of one project, from data the hub already has (no new IPC). */
export function useCardInfo(path: string, missing: boolean): CardInfo {
  const [info, setInfo] = useState<CardInfo>({ git: null, activity: null, idle: null })
  useEffect(() => {
    if (missing) return
    let live = true
    const load = (): void => {
      void limit(async () => {
        const [git, stats, sessions] = await Promise.all([
          window.hub.projects.gitInfo(path).catch(() => null),
          window.hub.stats.get({ days: 7, project: path }).catch(() => null),
          window.hub.sessions.list(path).catch(() => [])
        ])
        if (!live) return
        const last = latest(git?.lastCommit?.time,...sessions.map((s) => s.lastUsed))
        setInfo({ git, activity: stats ? activityPoints(stats.days) : null, idle: idleDays(last, Date.now()) })
      })
    }
    load()
    const offs = [window.hub.git.onChanged((p) => p === path && load())]
    return () => {
      live = false
      offs.forEach((o) => o())
    }
  }, [path, missing])
  return info
}
