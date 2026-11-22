import { StrictMode, useEffect } from 'react'
import { createRoot } from 'react-dom/client'
import './theme/themes.css'
import { applyTheme } from './theme/themes'
import { CanvasMascot } from './mascot/CanvasMascot'
import { MascotController } from './mascot/MascotController'
import { isOverMascot } from './mascot/petHit'

const SIZE = 200
/** Same pixels as the pet window; its own controller, fed by the HUD over IPC. */
const petController = new MascotController()
/** Pixels the pointer must move after press before it counts as a drag, not a click. */
const DRAG_PX = 5

function Pet(): React.JSX.Element {
  useEffect(() => {
    const syncTheme = (): void => void window.hub.theme.get().then(applyTheme)
    syncTheme()
    const offInputs = window.hub.pet.onInputs((i) => petController.set(i))
    let interactive = false
    let press: { x: number; y: number; dragging: boolean } | null = null
    // Main resets the window to click-through on every show; forget any stale hover/press state too.
    const offShown = window.hub.pet.onShown(() => {
      interactive = false
      press = null
      syncTheme()
    })
    const setInteractive = (on: boolean): void => {
      if (on === interactive) return
      interactive = on
      window.hub.pet.setInteractive(on)
    }
    const onMove = (e: MouseEvent): void => {
      if (press) {
        if (!press.dragging && Math.hypot(e.screenX - press.x, e.screenY - press.y) > DRAG_PX) {
          press.dragging = true
          window.hub.pet.dragStart()
        }
        if (press.dragging) window.hub.pet.dragMove()
        return
      }
      setInteractive(isOverMascot(e.clientX, e.clientY, SIZE))
    }
    const onDown = (e: MouseEvent): void => {
      if (e.button === 0 && isOverMascot(e.clientX, e.clientY, SIZE)) press = { x: e.screenX, y: e.screenY, dragging: false }
    }
    const onUp = (e: MouseEvent): void => {
      const p = press
      press = null
      if (!p) return
      if (p.dragging) window.hub.pet.dragEnd()
      else window.hub.pet.click()
      setInteractive(isOverMascot(e.clientX, e.clientY, SIZE))
    }
    window.addEventListener('mousemove', onMove)
    window.addEventListener('mousedown', onDown)
    window.addEventListener('mouseup', onUp)
    return () => {
      offInputs()
      offShown()
      window.removeEventListener('mousemove', onMove)
      window.removeEventListener('mousedown', onDown)
      window.removeEventListener('mouseup', onUp)
    }
  }, [])

  return <CanvasMascot controller={petController} size={SIZE} pet />
}

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <Pet />
  </StrictMode>
)
