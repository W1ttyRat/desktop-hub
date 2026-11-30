// Phase 34: connects the desktop companion (perch / toss / nap / dance) to the pet window and the HUD.
import { IPC } from '@shared/ipc'
import { Companion } from '../companion'
import { homeAreas } from './screenSpot'
import type { PetState } from './state'
import type { ZapJump } from './zapJump'

export function createPetCompanion(s: PetState, zap: ZapJump): Companion {
  return new Companion({
    win: () => s.win,
    size: () => s.size,
    homeAreas: () => homeAreas(s),
    allowPerch: () => s.options.onTop && !s.options.locked,
    locked: () => s.options.locked,
    setPose: (pose, facing) => s.toPet(IPC.petPose, { pose, facing: facing ?? null }),
    zapTo: (pos, done) => zap.to(pos, done),
    visible: () => !!s.win && !s.win.isDestroyed() && (s.win.isVisible() || s.fsHidden),
    hideForFullscreen: (hide) => {
      if (!s.win || s.win.isDestroyed()) return
      if (hide && s.win.isVisible() && !s.fsHidden) {
        s.fsHidden = true
        s.win.hide()
      } else if (!hide && s.fsHidden) {
        s.fsHidden = false
        s.win.showInactive()
      }
    },
    setHudMedia: (kind) => s.toHud(IPC.petMedia, kind),
    calm: () => s.move.calm,
    setOnTop: (on) => s.win?.setAlwaysOnTop(on && s.options.onTop, 'floating')
  })
}
