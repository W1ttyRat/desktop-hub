// IPC: Desktop pet and persona contracts.
import type { PetDisplay, PetOptions } from '../mascot/petOptions'
import type { MascotInputs } from '../mascot/mascot'
import type { BreakAction, BreakState } from '../pet/breaks'
import type { TestAnim } from '../mascot/testAnim'
import type { MoveStyle } from '../mascot/zap'
import type { CompanionSettings } from '../pet/desktop'
import type { MediaKind } from '../pet/media'
import type { Pose } from '../mascot/pose'
import type { PersonaEvent } from '../mascot/persona'
import type { Live2dCharacter } from '../mascot/live2d'

/** Part of `window.hub`; see HubApi in ./index. */
export interface PetApi {
  pet: {
    /** HUD → pet: mirror the mascot inputs (main relays them to the pet window). */
    pushInputs(inputs: MascotInputs): void
    /** Pet side: receive mirrored inputs. */
    onInputs(cb: (inputs: MascotInputs) => void): () => void
    /** Pet side: fires each time the pet is shown (re-read the theme). */
    onShown(cb: () => void): () => void
    /** Pet side: true while the pointer is over the mascot (window takes mouse), false = click-through. */
    setInteractive(on: boolean): void
    dragStart(): void
    dragMove(): void
    dragEnd(): void
    /** A click without drag: restore the HUD. */
    click(): void
    /** Pet side (phase 72): the head was stroked. */
    pat(): void
    /** HUD side (phase 72): the pet was patted. */
    onPatted(cb: () => void): () => void
    /** HUD side (phase 24): gaze from the global cursor while the pet is visible; null = tracking stopped. */
    onCursor(cb: (g: { x: number; y: number; dist: number } | null) => void): () => void
    /** HUD side: the pet was clicked (the HUD is about to come back). */
    onClicked(cb: () => void): () => void
    /** HUD → pet (phase 27): the "roam" toggle, so the pet only strolls along the desktop edge while it is on. */
    setRoam(on: boolean): void
    /** Pet side: receive the roam toggle. */
    onRoam(cb: (on: boolean) => void): () => void
    /** Pet side: ask main for a short stroll along the desktop edge. */
    walk(): void
    /** Pet side: stroll progress; `dir` is the walking direction. */
    onWalking(cb: (w: { moving: boolean; dir: 1 | -1 }) => void): () => void
    /** HUD → pet (phase 30): movement style + calm switch; main stores them and zaps (or walks) the stroll accordingly. */
    setMove(m: { style: MoveStyle; calm: boolean }): void
    /** Pet side: a zap beat to play. `out`/`in` last `ms`; `end` means the zap is over (hit area back on). */
    onZap(cb: (z: { phase: 'out' | 'in' | 'end'; ms: number; calm: boolean }) => void): () => void
    /** HUD → pet (phase 34): perch / nap / video / music settings; main owns the behaviour. */
    setCompanion(c: CompanionSettings): void
    /** HUD side (phase 63): what the in-app mascot reacts to (already filtered by the toggles and calm mode). */
    onMedia(cb: (kind: MediaKind) => void): () => void
    /** HUD → pet (phase 58): opacity, lock, monitor, stroll and always-on-top. */
    setOptions(o: PetOptions): void
    /** HUD side (phase 58): the monitors the pet can be tied to. */
    displays(): Promise<PetDisplay[]>
    /** HUD → pet (phase 60): show the pet and force a test animation; null = back to normal. */
    test(anim: TestAnim | null): void
    /** Pet side (phase 60): the forced test animation; it beats every other pose. */
    onTest(cb: (anim: TestAnim | null) => void): () => void
    /** HUD → pet (phase 62): the break offer / countdown. Main also times its end, as a minimized HUD's timers are slowed. */
    setBreak(state: BreakState): void
    /** Pet side (phase 62): the break state to show. */
    onBreakState(cb: (state: BreakState) => void): () => void
    /** Pet side (phase 62): a button on the pet's break card. */
    breakAction(action: BreakAction): void
    /** HUD side (phase 62): a button pressed on the pet, or `alarm` when the countdown has run out. */
    onBreakEvent(cb: (e: BreakAction | 'alarm') => void): () => void
    /** Pet side (phase 34): main forces a body pose (perch, dangle, tossed, land, laydown, dance, arrive, leave); null = normal. */
    onPose(cb: (p: { pose: Pose | null; facing: 1 | -1 | null }) => void): () => void
  }
  persona: {
    /** One fresh line from Claude for `event`, or null (failure/timeout/not signed in): use the bank then. */
    /** `character` picks an installed pack's persona. */
    freshLine(event: PersonaEvent, bond: number, character: Live2dCharacter): Promise<string | null>
  }
}

export const petChannels = {
  personaFreshLine: 'persona:fresh-line',
  petPushInputs: 'pet:push-inputs',
  petInputs: 'pet:inputs',
  petShown: 'pet:shown',
  petInteractive: 'pet:interactive',
  petDragStart: 'pet:drag-start',
  petDragMove: 'pet:drag-move',
  petDragEnd: 'pet:drag-end',
  petClick: 'pet:click',
  petCursor: 'pet:cursor',
  petClicked: 'pet:clicked',
  petPat: 'pet:pat',
  petPatted: 'pet:patted',
  petRoamFlag: 'pet:roam-flag',
  petRoam: 'pet:roam',
  petWalk: 'pet:walk',
  petWalking: 'pet:walking',
  petMove: 'pet:move',
  petZap: 'pet:zap',
  petCompanion: 'pet:companion',
  petMedia: 'pet:media',
  petOptions: 'pet:options',
  petDisplays: 'pet:displays',
  petPose: 'pet:pose',
  petTest: 'pet:test',
  petBreakState: 'pet:break-state',
  petBreakAction: 'pet:break-action'
} as const
