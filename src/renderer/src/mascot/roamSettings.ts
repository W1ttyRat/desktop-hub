import { AskGate, isChattiness, type Chattiness } from '@shared/ask'
import { isMoveStyle, type MoveStyle } from '@shared/zap'
import { DEFAULT_COMPANION, sanitizeCompanion, type CompanionSettings } from '@shared/desktop'

const KEY = 'mascot.chattiness'

export function loadChattiness(): Chattiness {
  try {
    const v = localStorage.getItem(KEY)
    return isChattiness(v) ? v : 'normal'
  } catch {
    return 'normal'
  }
}

/** The one throttle for the roaming mascot's questions; its `level` is also the remark frequency. */
export const askGate = new AskGate()
askGate.level = loadChattiness()

export function saveChattiness(c: Chattiness): void {
  askGate.level = c
  try {
    localStorage.setItem(KEY, c)
  } catch {
    /* applies for this run only */
  }
}

// Phase 30: how the roaming mascot travels (zap = glitch-teleport, smooth = the old walk) and the calm / reduced-motion switch.
const STYLE_KEY = 'mascot.moveStyle'
const CALM_KEY = 'mascot.calm'

export function loadMoveStyle(): MoveStyle {
  try {
    const v = localStorage.getItem(STYLE_KEY)
    return isMoveStyle(v) ? v : 'zap'
  } catch {
    return 'zap'
  }
}

export function loadCalm(): boolean {
  try {
    return localStorage.getItem(CALM_KEY) === '1'
  } catch {
    return false
  }
}

/** Live values read by the roaming layer every frame; the setters persist and tell the pet (via main). */
export const moveSettings: { style: MoveStyle; calm: boolean } = { style: loadMoveStyle(), calm: loadCalm() }

function pushMove(): void {
  try {
    window.hub?.pet.setMove({ style: moveSettings.style, calm: moveSettings.calm })
  } catch {
    /* pet window not up yet; main also gets this on startup */
  }
}

export function saveMoveStyle(s: MoveStyle): void {
  moveSettings.style = s
  try {
    localStorage.setItem(STYLE_KEY, s)
  } catch {
    /* applies for this run only */
  }
  pushMove()
}

export function saveCalm(c: boolean): void {
  moveSettings.calm = c
  try {
    localStorage.setItem(CALM_KEY, c ? '1' : '0')
  } catch {
    /* applies for this run only */
  }
  window.dispatchEvent(new Event('hub:calm-changed'))
  pushMove()
}

// Phase 34: perch on windows / nap when away / dance to music. Main owns the behaviour; this is the saved choice.
const COMPANION_KEY = 'mascot.companion'

function loadCompanion(): CompanionSettings {
  try {
    const raw = localStorage.getItem(COMPANION_KEY)
    return raw ? sanitizeCompanion(JSON.parse(raw)) : DEFAULT_COMPANION
  } catch {
    return DEFAULT_COMPANION
  }
}

export const companionSettings: CompanionSettings = loadCompanion()

function pushCompanion(): void {
  try {
    window.hub?.pet.setCompanion({ ...companionSettings })
  } catch {
    /* pet window not up yet; sent again on startup */
  }
}

export function saveCompanion(patch: Partial<CompanionSettings>): void {
  Object.assign(companionSettings, sanitizeCompanion({ ...companionSettings, ...patch }))
  try {
    localStorage.setItem(COMPANION_KEY, JSON.stringify(companionSettings))
  } catch {
    /* applies for this run only */
  }
  pushCompanion()
}

export const syncMoveToPet = (): void => {
  pushMove()
  pushCompanion()
}
