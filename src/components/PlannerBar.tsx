import { useEffect, useRef, type ReactNode } from 'react'
import { ChevronLeft } from 'lucide-react'

export default function PlannerBar({
  title,
  close,
  children,
}: {
  title: string
  close: () => void
  children?: ReactNode
}) {
  const heading = useRef<HTMLHeadingElement>(null)
  useEffect(() => {
    heading.current?.focus({ preventScroll: true })
  }, [])
  return (
    <div className="planner-bar">
      <button aria-label="Map, back to places" onClick={close}>
        <ChevronLeft size={21} /> Map
      </button>
      <h1 ref={heading} tabIndex={-1}>
        {title}
      </h1>
      {children}
    </div>
  )
}
