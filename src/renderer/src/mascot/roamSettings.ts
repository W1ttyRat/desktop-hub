import { AskGate, isChattiness, type Chattiness } from '@shared/mascot/ask'
import { isMoveStyle, type MoveStyle } from '@shared/mascot/zap'
import { isRoamArea, type RoamArea } from '@shared/pet/roam'
import { sanitizePetOptions, type PetOptions } from '@shared/mascot/petOptions'
import { DEFAULT_COMPANION, sanitizeCompanion, type CompanionSettings } from '@shared/pet/desktop'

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

// Phase 65: the characters' signature effects. The pet window reads the same storage.
const SIGNATURE_KEY = 'mascot.signatureFx'

export function loadSignatureFx(): boolean {
  try {
    return localStorage.getItem(SIGNATURE_KEY) !== '0'
  } catch {
    return true
  }
}

export function saveSignatureFx(on: boolean): void {
  try {
    localStorage.setItem(SIGNATURE_KEY, on ? '1' : '0')
  } catch {
    /* the default stays for this run */
  }
}

// Frame rate of the walking and desktop mascot: 30 by default, 60 on request (smoother, costs more CPU).
const SMOOTH_KEY = 'mascot.smooth60'
const readSmooth = (): boolean => {
  try {
    return localStorage.getItem(SMOOTH_KEY) === '1'
  } catch {
    return false
  }
}
let smooth60 = readSmooth()
// The pet window and the HUD share the storage; the event tells the other one.
if (typeof window !== 'undefined') window.addEventListener('storage', (e) => e.key === SMOOTH_KEY && (smooth60 = readSmooth()))

export const loadSmooth60 = (): boolean => smooth60
/** The cap for the pet and the roaming mascot. */
export const petFps = (): number => (smooth60 ? 60 : 30)

export function saveSmooth60(on: boolean): void {
  smooth60 = on
  try {
    localStorage.setItem(SMOOTH_KEY, on ? '1' : '0')
  } catch {
    /* applies to this run only */
  }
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

// Phase 58: where the roaming mascot may go, and the pet window options (main applies them).
const AREA_KEY = 'mascot.roamArea'
const PET_KEY = 'mascot.petOptions'

function loadRoamArea(): RoamArea {
  try {
    const v = localStorage.getItem(AREA_KEY)
    return isRoamArea(v) ? v : 'anywhere'
  } catch {
    return 'anywhere'
  }
}

/** Read by the roaming layer every frame. */
export const roamArea: { value: RoamArea } = { value: loadRoamArea() }

export function saveRoamArea(a: RoamArea): void {
  roamArea.value = a
  try {
    localStorage.setItem(AREA_KEY, a)
  } catch {
    /* applies for this run only */
  }
}

function loadPetOptions(): PetOptions {
  try {
    return sanitizePetOptions(JSON.parse(localStorage.getItem(PET_KEY) ?? 'null'))
  } catch {
    return sanitizePetOptions(null)
  }
}

export const petOptions: PetOptions = loadPetOptions()

function pushPetOptions(): void {
  try {
    window.hub?.pet.setOptions({ ...petOptions })
  } catch {
    /* pet window not up yet; sent again on startup */
  }
}

export function savePetOptions(patch: Partial<PetOptions>): void {
  Object.assign(petOptions, sanitizePetOptions({ ...petOptions, ...patch }))
  try {
    localStorage.setItem(PET_KEY, JSON.stringify(petOptions))
  } catch {
    /* applies for this run only */
  }
  pushPetOptions()
}

export const syncMoveToPet = (): void => {
  pushMove()
  pushCompanion()
  pushPetOptions()
}
