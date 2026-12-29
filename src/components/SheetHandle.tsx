import { useRef, type PointerEvent } from 'react'

export type Height = 'peek' | 'normal' | 'expanded'
const heights: Height[] = ['peek', 'normal', 'expanded']

export default function SheetHandle({ height, change }: { height: Height; change: (h: Height) => void }) {
  const drag = useRef<{ pointer: number; y: number; start: number; limit: number; sheet: HTMLElement }>()
  const moved = useRef(false)

  function start(e: PointerEvent<HTMLButtonElement>) {
    if (!e.isPrimary || e.button !== 0) return
    const sheet = e.currentTarget.parentElement!
    e.currentTarget.setPointerCapture(e.pointerId)
    moved.current = false
    drag.current = {
      pointer: e.pointerId,
      y: e.clientY,
      start: sheet.offsetHeight,
      limit: sheet.parentElement!.offsetHeight,
      sheet,
    }
  }

  function move(e: PointerEvent<HTMLButtonElement>) {
    const current = drag.current
    if (!current || current.pointer !== e.pointerId) return
    const delta = current.y - e.clientY
    if (!moved.current && Math.abs(delta) < 6) return
    moved.current = true
    const { sheet, start, limit } = current
    sheet.style.height = Math.max(limit * 0.19, Math.min(limit * 0.85, start + delta)) + 'px'
  }

  function finish(e: PointerEvent<HTMLButtonElement>) {
    const current = drag.current
    if (!current || current.pointer !== e.pointerId) return
    drag.current = undefined
    current.sheet.style.removeProperty('height')
    if (!moved.current || e.type !== 'pointerup') return
    const delta = current.y - e.clientY
    const direction = Math.abs(delta) < 20 ? 0 : Math.sign(delta)
    change(heights[Math.min(2, Math.max(0, heights.indexOf(height) + direction))])
  }

  return (
    <button
      className="resize"
      aria-label={height === 'expanded' ? 'Show more map' : 'Show more places'}
      aria-expanded={height === 'expanded'}
      onPointerDown={start}
      onPointerMove={move}
      onPointerUp={finish}
      onLostPointerCapture={finish}
      onPointerCancel={finish}
      onClick={(e) => {
        if (!moved.current || !e.detail) change(height === 'normal' ? 'expanded' : 'normal')
      }}
      onKeyDown={(e) => {
        if (e.key === 'ArrowUp' || e.key === 'ArrowDown') {
          e.preventDefault()
          change(heights[Math.min(2, Math.max(0, heights.indexOf(height) + (e.key === 'ArrowUp' ? 1 : -1)))])
        }
      }}
    >
      <span />
    </button>
  )
}
