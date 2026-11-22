import { join } from 'node:path'
import { app, BrowserWindow, nativeImage, type Tray } from 'electron'
import { createHudWindow } from './windows/hud'
import { createPet, type PetHandle } from './windows/pet'
import { createTray } from './tray'
import { registerIpc } from './ipc'
import { stopProjectWatcher } from './projects/service'
import { closeAllSessions } from './claude/sessionIpc'

const spikeArg = process.argv.find((a) => a === '--spike' || a.startsWith('--spike='))

let hud: BrowserWindow | null = null
let tray: Tray | null = null
let pet: PetHandle | null = null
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
  hud = createHudWindow(icon)
  hud.on('close', (e) => {
    if (!quitting) {
      e.preventDefault()
      hud?.hide()
    }
  })
  tray = createTray(icon, () => hud, quit)

  // Pet mode: the mascot sits on the desktop while the HUD is minimized or hidden to the tray.
  pet = createPet(() => hud, showHud)
  hud.on('minimize', () => pet?.show())
  hud.on('hide', () => {
    if (!quitting) pet?.show()
  })
  hud.on('restore', () => pet?.hide())
  hud.on('show', () => pet?.hide())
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
  tray?.destroy()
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
    quitting = true
    void stopProjectWatcher()
  })
  // Tray keeps the app alive; never quit just because the window is hidden.
  app.on('window-all-closed', () => {})
  void main()
}
