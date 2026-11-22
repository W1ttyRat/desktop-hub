import { useEffect, useRef, type RefObject } from 'react'
import { mascotDirector } from './director'

/** How far (px) from the mascot the pointer still moves its eyes all the way. */
const REACH = 400
/** Movement (px) after mouse-down that turns a click into a drag. */
const DRAG_PX = 6

/**
 * 6b: eye-follow over the whole window, poke on click, drag on press-and-move.
 * Returns the mouse-down handler for the canvas. All gating (the interactions toggle) lives in the director.
 */
export function usePointerInteractions(ref: RefObject<HTMLElement | null>): {
  onMouseDown: (e: React.MouseEvent) => void
} {
  const press = useRef<{ x: number; y: number; dragged: boolean } | null>(null)

  useEffect(() => {
    const onMove = (e: MouseEvent): void => {
      const r = ref.current?.getBoundingClientRect()
      if (!r) return
      const over = e.clientX >= r.left && e.clientX <= r.right && e.clientY >= r.top && e.clientY <= r.bottom
      mascotDirector.pointer(
        (e.clientX - (r.left + r.width / 2)) / REACH,
        (e.clientY - (r.top + r.height / 2)) / REACH,
        over
      )
      const p = press.current
      if (p && !p.dragged && Math.hypot(e.clientX - p.x, e.clientY - p.y) > DRAG_PX) {
        p.dragged = true
        mascotDirector.dragStart()
      }
    }
    const onUp = (): void => {
      const p = press.current
      press.current = null
      if (!p) return
      if (p.dragged) mascotDirector.dragEnd()
      else mascotDirector.poke()
    }
    const onLeave = (): void => mascotDirector.pointerLeft()
    window.addEventListener('mousemove', onMove)
    window.addEventListener('mouseup', onUp)
    document.addEventListener('mouseleave', onLeave)
    return () => {
      window.removeEventListener('mousemove', onMove)
      window.removeEventListener('mouseup', onUp)
      document.removeEventListener('mouseleave', onLeave)
    }
  }, [ref, press])

  return {
    onMouseDown: (e) => {
      press.current = { x: e.clientX, y: e.clientY, dragged: false }
    }
  }
}
