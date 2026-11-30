import { execFile } from 'node:child_process'
import { parseSnapshotLine, type WaitingToast } from '@shared/notifications/report'
import { snapshotScript } from './snapshotScript'

export interface SnapshotResult {
  toasts: WaitingToast[]
  /** Set when Windows denied access or PowerShell failed; the report shows it on the mail/notification cards. */
  error?: string
}

/** Reads the action center once. Never rejects. */
export function readWaitingToasts(withText: boolean): Promise<SnapshotResult> {
  return new Promise((resolve) => {
    execFile(
      'powershell.exe',
      ['-NoLogo', '-NoProfile', '-NonInteractive', '-EncodedCommand', Buffer.from(snapshotScript(withText), 'utf16le').toString('base64')],
      { windowsHide: true, timeout: 20_000, maxBuffer: 4 * 1024 * 1024 },
      (err, stdout) => {
        let toasts: WaitingToast[] | null = null
        let error: string | undefined
        for (const line of stdout.split(/\r?\n/)) {
          const m = parseSnapshotLine(line, withText)
          if (!m) continue
          if (m.t === 'snap') toasts = m.items
          else if (m.t === 'status' && m.value !== 'Allowed') error = 'Windows denied notification access (Settings → Privacy & security → Notifications)'
          else if (m.t === 'error') error = 'Could not read Windows notifications'
        }
        if (toasts) resolve({ toasts })
        else resolve({ toasts: [], error: error ?? (err ? 'Could not read Windows notifications' : 'No answer from Windows') })
      }
    )
  })
}
