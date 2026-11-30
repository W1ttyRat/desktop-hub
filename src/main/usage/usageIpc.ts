import { writeFileSync } from 'node:fs'
import { BrowserWindow, dialog, ipcMain } from 'electron'
import type { SDKMessage } from '@anthropic-ai/claude-agent-sdk'
import { IPC, type UsageData } from '@shared/ipc'
import {
  addDelta, applyCumulative, dayKey, modelsFromSdk, oneShotEntry, usageCsv, ZERO, type UsageNumbers
} from '@shared/metrics/usage'
import { createSessionIndex } from '../store/sessions'
import { createUsageStore } from '../store/usage'

let store: ReturnType<typeof createUsageStore> | null = null
const usage = (): ReturnType<typeof createUsageStore> => (store ??= createUsageStore())

function changed(): void {
  for (const w of BrowserWindow.getAllWindows()) if (!w.isDestroyed()) w.webContents.send(IPC.usageChanged)
}

const safe = (fn: () => void): void => {
  try {
    fn()
    changed()
  } catch (e) {
    console.warn('[usage] not recorded:', e instanceof Error ? e.message : e)
  }
}

/** A tab's cumulative per-model totals after a result. */
export function recordSession(snap: { sessionId: string; project: string; models: Record<string, UsageNumbers> }): void {
  safe(() => usage().update((es) => applyCumulative(es, { ...snap, day: dayKey(Date.now()) })))
}

/** A hub one-shot SDK call: its result message carries the usage (a fresh query, so no baseline). */
export function recordOneShot(source: string, messages: SDKMessage[]): void {
  const res = messages.find((m) => m.type === 'result')
  if (!res || res.type !== 'result') return
  const day = dayKey(Date.now())
  safe(() =>
    usage().update((es) => {
      let next = es
      for (const [model, n] of Object.entries(modelsFromSdk(res.modelUsage))) next = addDelta(next, oneShotEntry(source, day, model, n))
      return next
    })
  )
}

/** A direct Messages API call: tokens only (the response has no cost). */
export function recordDirect(source: string, model: string, t: { input: number; output: number }): void {
  safe(() =>
    usage().update((es) => addDelta(es, oneShotEntry(source, dayKey(Date.now()), model, { ...ZERO, inputTokens: t.input, outputTokens: t.output })))
  )
}

export function registerUsageIpc(): void {
  ipcMain.handle(IPC.usageGet, (): UsageData => {
    const entries = usage().list()
    const idx = createSessionIndex()
    const titles: Record<string, string> = {}
    for (const p of new Set(entries.map((e) => e.project).filter((p): p is string => !!p))) {
      for (const s of idx.list(p)) titles[s.sessionId] = s.title
    }
    return { entries, titles }
  })
  ipcMain.handle(IPC.usageClear, () => {
    usage().clear()
    changed()
  })
  ipcMain.handle(IPC.usageExport, async (e): Promise<string | null> => {
    const win = BrowserWindow.fromWebContents(e.sender)
    const opts = { title: 'Export usage', defaultPath: `hub-usage-${dayKey(Date.now())}.csv`, filters: [{ name: 'CSV', extensions: ['csv'] }] }
    const r = win ? await dialog.showSaveDialog(win, opts) : await dialog.showSaveDialog(opts)
    if (r.canceled || !r.filePath) return null
    writeFileSync(r.filePath, usageCsv(usage().list()), 'utf8')
    return r.filePath
  })
}
