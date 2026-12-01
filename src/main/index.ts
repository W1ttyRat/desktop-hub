import { join } from 'node:path'
import { app, BrowserWindow, globalShortcut, ipcMain, nativeImage } from 'electron'
import { createHudWindow } from './windows/hud'
import { registerBrowserIpc } from './browser/browserIpc'
import { createPet, type PetHandle } from './windows/pet'
import { createTray, type TrayHandle } from './tray'
import { startTaskAlerts, taskbarFor } from './tasks/tasksIpc'
import { startOutside, stopOutside } from './outside/outsideIpc'
import { registerPhoneIpc } from './phone/phoneIpc'
import { shutdownRoutines, startRoutines } from './routines/routinesIpc'
import { startReport } from './report/reportIpc'
import { isStartupLaunch } from '@shared/notifications/report'
import { shutdownPcNotify, startPcNotify } from './pcnotify/pcnotifyIpc'
import { registerIpc } from './ipc'
import { registerAppearanceIpc } from './appearanceIpc'
import { registerShellIpc } from './shellIpc'
import { createQuick, type QuickHandle } from './quick/quickWindow'
import { createHotkeyManager, type HotkeyManager } from './quick/hotkey'
import { settings } from './store/settings'
import { sanitizeHotkey } from '@shared/ui/hotkey'
import { IPC } from '@shared/ipc'
import { stopProjectWatcher } from './projects/service'
import { closeAllSessions } from './claude/sessionIpc'
import { flushStats } from './stats/statsIpc'
import { shutdownVoice } from './voice/voiceIpc'
import { shutdownTerminals } from './terminal/terminalIpc'

/** Started by the Windows login item: stay in the tray (pet on the desktop) instead of opening the HUD. */
const startupLaunch = isStartupLaunch(process.argv)
const spikeArg = process.argv.find((a) => a === '--spike' || a.startsWith('--spike='))

let hud: BrowserWindow | null = null
let tray: TrayHandle | null = null
let pet: PetHandle | null = null
let quick: QuickHandle | null = null
let hotkey: HotkeyManager | null = null
let quitting = false

function iconPath(): string {
  return app.isPackaged ? join(process.resourcesPath, 'icon.png') : join(import.meta.dirname, '../../resources/icon.png')
}

async function main(): Promise<void> {
  await app.whenReady()

  if (spikeArg) {
    const { runSpike } = await import('./claude/spike')
    const code = await runSpike(spikeArg).catch((e) => {
      console.error(e)
      return 1
    })
    app.exit(code)
    return
  }

  registerIpc()
  const icon = nativeImage.createFromPath(iconPath())
  hud = createHudWindow(icon, startupLaunch)
  registerAppearanceIpc(hud)
  registerShellIpc(hud)
  registerBrowserIpc(() => hud)
  hud.on('close', (e) => {
    if (!quitting) {
      e.preventDefault()
      hud?.hide()
    }
  })
  tray = createTray(icon, () => hud, quit)
  // Phase 15: tray badge, taskbar signals and toasts follow the background tasks (toasts stay quiet while the HUD is focused).
  startTaskAlerts({
    hudFocused: () => !!hud && hud.isVisible() && !hud.isMinimized() && hud.isFocused(),
    showHud,
    onSummary: (s) => tray?.setSummary(s),
    taskbar: taskbarFor(hud),
    log: (l) => console.log(l)
  })

  // Phase 70: Claude sessions in a terminal or another app (after the alerts, which push task changes to the UI).
  startOutside()

  // Phase 28: optional phone push (ntfy); topic in safeStorage, off by default.
  registerPhoneIpc(() => !!hud && hud.isVisible() && !hud.isMinimized() && hud.isFocused())

  // Phase 16: mascot reacts to new PC notifications (opt-in; listener runs only while switched on).
  startPcNotify()

  // Phase 17: scheduled routines (morning git briefing); toasts follow the same focus rule as phase 15.
  startRoutines({
    hudFocused: () => !!hud && hud.isVisible() && !hud.isMinimized() && hud.isFocused(),
    showHud,
    log: (l) => console.log(l)
  })

  // Phase 21: "needs your attention" report on the first launch of the day.
  startReport({
    hudFocused: () => !!hud && hud.isVisible() && !hud.isMinimized() && hud.isFocused(),
    showHud,
    log: (l) => console.log(l)
  })

  // Pet mode: the mascot sits on the desktop while the HUD is minimized or hidden to the tray.
  pet = createPet(() => hud, showHud)
  hud.on('minimize', () => pet?.show())
  hud.on('hide', () => {
    if (!quitting) pet?.show()
  })
  hud.on('restore', () => pet?.hide())
  hud.on('show', () => pet?.hide())
  if (startupLaunch) {
    hud.removeAllListeners('ready-to-show') // createHudWindow shows on ready; a login start stays hidden
    pet.show()
  }

  // Global quick prompt: window + configurable hotkey (conflicts are reported, never thrown).
  quick = createQuick(() => hud, showHud)
  hotkey = createHotkeyManager(globalShortcut, () => quick?.toggle())
  hotkey.apply(sanitizeHotkey(settings().get('hotkey')))
  ipcMain.handle(IPC.quickGetHotkey, () => hotkey?.state())
  ipcMain.handle(IPC.quickSetHotkey, (_e, next: unknown) => {
    const wanted = sanitizeHotkey(next)
    const state = hotkey?.apply(wanted)
    // Persist what the user asked for (even if taken right now) so the error stays visible and retryable.
    settings().set('hotkey', wanted)
    return state
  })
}

/** Bring the HUD back from minimized/hidden; the pet hides itself via the HUD's restore/show events. */
function showHud(): void {
  if (!hud) return
  if (hud.isMinimized()) hud.restore()
  hud.show()
  hud.focus()
  pet?.hide()
}

function quit(): void {
  quitting = true
  pet?.destroy()
  quick?.destroy()
  tray?.tray.destroy()
  app.quit()
}

if (!spikeArg && !app.requestSingleInstanceLock()) {
  app.quit()
} else {
  app.on('second-instance', () => {
    showHud()
  })
  app.on('before-quit', () => {
    closeAllSessions()
    flushStats()
    shutdownVoice()
    shutdownPcNotify()
    shutdownRoutines()
    shutdownTerminals()
    stopOutside()
    hotkey?.dispose()
    quitting = true
    void stopProjectWatcher()
  })
  // Tray keeps the app alive; never quit just because the window is hidden.
  app.on('window-all-closed', () => {})
  void main()
}
