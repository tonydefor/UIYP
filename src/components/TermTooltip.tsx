import { useEffect, useId, useLayoutEffect, useRef, useState, type ReactNode } from 'react'
import { placeTooltip } from '../lib/tooltipPlacement'
import { getGlossaryEntry, glossaryIdsForLabel, type GlossaryTermId } from '../lib/underwriting/glossary'
import { useGlossary } from './glossary-context'

type TermTooltipProps = {
  termId: GlossaryTermId
  children?: ReactNode
}

function canHover(): boolean {
  return typeof window.matchMedia === 'function' && window.matchMedia('(hover: hover)').matches
}

export function TermTooltip({ termId, children }: TermTooltipProps) {
  const entry = getGlossaryEntry(termId)
  const tipId = useId()
  const { openGlossary } = useGlossary()
  const [open, setOpen] = useState(false)
  const [position, setPosition] = useState({ top: 0, left: 0 })
  const triggerRef = useRef<HTMLButtonElement>(null)
  const popoverRef = useRef<HTMLDivElement>(null)
  const closeTimer = useRef<number | null>(null)
  const openedByFocus = useRef(false)

  function clearCloseTimer() {
    if (closeTimer.current !== null) {
      window.clearTimeout(closeTimer.current)
      closeTimer.current = null
    }
  }

  function scheduleClose() {
    clearCloseTimer()
    closeTimer.current = window.setTimeout(() => setOpen(false), 140)
  }

  useLayoutEffect(() => {
    if (!open || !triggerRef.current || !popoverRef.current) {
      return
    }
    const anchor = triggerRef.current.getBoundingClientRect()
    const popover = popoverRef.current.getBoundingClientRect()
    const next = placeTooltip({
      anchor,
      popoverWidth: popover.width,
      popoverHeight: popover.height,
      viewportWidth: window.innerWidth,
      viewportHeight: window.innerHeight,
    })
    setPosition({ top: next.top, left: next.left })
  }, [open, termId])

  useEffect(() => {
    if (!open) {
      return
    }
    function onKey(event: KeyboardEvent) {
      if (event.key === 'Escape') {
        setOpen(false)
      }
    }
    function onPointerDown(event: PointerEvent) {
      const target = event.target
      if (!(target instanceof Node)) {
        return
      }
      if (triggerRef.current?.contains(target) || popoverRef.current?.contains(target)) {
        return
      }
      setOpen(false)
    }
    document.addEventListener('keydown', onKey)
    document.addEventListener('pointerdown', onPointerDown)
    return () => {
      document.removeEventListener('keydown', onKey)
      document.removeEventListener('pointerdown', onPointerDown)
    }
  }, [open])

  useEffect(() => () => clearCloseTimer(), [])

  return (
    <span className="inline-flex max-w-full align-baseline" onMouseEnter={() => {
      if (!canHover()) {
        return
      }
      clearCloseTimer()
      setOpen(true)
    }} onMouseLeave={() => {
      if (canHover()) {
        scheduleClose()
      }
    }}>
      <button
        ref={triggerRef}
        type="button"
        className="glossary-trigger inline-flex max-w-full items-baseline gap-0.5 border-b border-dotted border-forest/70 bg-transparent p-0 text-left text-inherit"
        aria-expanded={open}
        aria-describedby={open ? tipId : undefined}
        onClick={(event) => {
          event.preventDefault()
          event.stopPropagation()
          if (canHover()) {
            return
          }
          if (openedByFocus.current) {
            openedByFocus.current = false
            return
          }
          setOpen((current) => !current)
        }}
        onFocus={(event) => {
          clearCloseTimer()
          if (canHover() || event.currentTarget.matches(':focus-visible')) {
            openedByFocus.current = !canHover()
            setOpen(true)
          }
        }}
        onBlur={(event) => {
          const next = event.relatedTarget
          if (next instanceof Node && popoverRef.current?.contains(next)) {
            return
          }
          setOpen(false)
        }}
      >
        <span>{children ?? entry.term}</span>
        <span className="glossary-affordance ml-0.5 text-[10px] leading-none text-forest" aria-hidden="true">
          ?
        </span>
      </button>
      {open ? (
        <div
          ref={popoverRef}
          id={tipId}
          role="tooltip"
          className="glossary-popover z-[70] max-h-[min(16rem,calc(100vh-1rem))] w-[min(18rem,calc(100vw-1rem))] overflow-auto rounded-lg border border-line bg-card p-3 text-left shadow-lg"
          style={{ position: 'fixed', top: position.top, left: position.left }}
          onMouseEnter={clearCloseTimer}
          onMouseLeave={() => {
            if (canHover()) {
              scheduleClose()
            }
          }}
        >
          <p className="text-xs font-medium uppercase tracking-wide text-forest">{entry.term}</p>
          <p className="mt-1 text-sm font-medium text-ink">{entry.fullName}</p>
          <p className="mt-1 text-sm leading-5 text-muted">{entry.shortExplanation}</p>
          {entry.typicalBenchmark ? <p className="mt-2 text-xs leading-5 text-muted">{entry.typicalBenchmark}</p> : null}
          <button
            type="button"
            className="mt-2 text-sm font-medium text-forest"
            onClick={(event) => {
              event.preventDefault()
              event.stopPropagation()
              setOpen(false)
              openGlossary(termId)
            }}
          >
            See all terms →
          </button>
        </div>
      ) : null}
    </span>
  )
}

export function TermLabel({ label }: { label: string }) {
  const ids = glossaryIdsForLabel(label)
  const exact = ids.length === 1 && getGlossaryEntry(ids[0]).term.toLowerCase() === label.toLowerCase()
  if (exact) {
    return <TermTooltip termId={ids[0]} />
  }
  if (ids.length === 0) {
    return <>{label}</>
  }
  return (
    <span className="inline-flex max-w-full flex-wrap items-baseline gap-x-1.5 gap-y-1">
      <span>{label}</span>
      {ids.slice(0, 2).map((id) => (
        <TermTooltip key={id} termId={id} />
      ))}
    </span>
  )
}

export function TermCluster({ ids }: { ids: readonly GlossaryTermId[] }) {
  return (
    <p className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 text-sm">
      <span className="text-xs uppercase tracking-wide text-muted">Quick definitions</span>
      {ids.map((id) => (
        <TermTooltip key={id} termId={id} />
      ))}
    </p>
  )
}
