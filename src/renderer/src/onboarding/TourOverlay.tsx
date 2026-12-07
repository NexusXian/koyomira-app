import { useEffect, useLayoutEffect, useRef, type CSSProperties } from 'react'
import { createPortal } from 'react-dom'
import { useNav } from '../stores/nav'
import { useOnboarding } from '../stores/onboarding'
import { useWorkspace } from '../stores/workspace'
import type { TourStep } from './tourSteps'
import { TourTooltip } from './TourTooltip'
import { useTour } from './useTour'

const PAD = 6
const GAP = 12
const EDGE = 8
const RADIUS = 10
/** How long a step waits for its element, e.g. while another page is opening. */
const TARGET_WAIT_MS = 1500

interface Box {
  left: number
  top: number
  width: number
  height: number
}

interface Point {
  left: number
  top: number
}

interface Placement extends Point {
  side: TourStep['placement'] | 'over'
}

const hidden: CSSProperties = { visibility: 'hidden' }

/** The highlighted area: the element plus clear space, kept inside the window. */
function spotlightOf(element: HTMLElement): Box {
  const rect = element.getBoundingClientRect()
  const left = Math.max(0, rect.left - PAD)
  const top = Math.max(0, rect.top - PAD)
  return {
    left,
    top,
    width: Math.max(0, Math.min(window.innerWidth, rect.right + PAD) - left),
    height: Math.max(0, Math.min(window.innerHeight, rect.bottom + PAD) - top)
  }
}

/** A window-sized mask with a rounded hole; clicks inside the hole reach the element below. */
function maskClip({ left: x, top: y, width: w, height: h }: Box): string {
  const r = Math.min(RADIUS, w / 2, h / 2)
  const arc = (dx: number, dy: number): string => `a${r} ${r} 0 0 1 ${dx} ${dy}`
  const hole =
    `M${x + r} ${y}h${w - 2 * r}${arc(r, r)}v${h - 2 * r}${arc(-r, r)}` +
    `h${2 * r - w}${arc(-r, -r)}v${2 * r - h}${arc(r, -r)}z`
  return `path(evenodd, 'M0 0H${window.innerWidth}V${window.innerHeight}H0z ${hole}')`
}

const OPPOSITE = { top: 'bottom', bottom: 'top', left: 'right', right: 'left' } as const

/** Preferred side, else the opposite side, else over the target; always inside the window. */
function tooltipPosition(target: Box, tip: Box, side: TourStep['placement']): Placement {
  const { innerWidth: vw, innerHeight: vh } = window
  const within = (value: number, max: number): number => Math.max(EDGE, Math.min(max, value))
  const x = within(target.left + target.width / 2 - tip.width / 2, vw - EDGE - tip.width)
  const y = within(target.top + target.height / 2 - tip.height / 2, vh - EDGE - tip.height)
  const beside: Record<TourStep['placement'], Point> = {
    top: { left: x, top: target.top - GAP - tip.height },
    bottom: { left: x, top: target.top + target.height + GAP },
    left: { left: target.left - GAP - tip.width, top: y },
    right: { left: target.left + target.width + GAP, top: y }
  }
  const fits = ({ left, top }: Point): boolean =>
    left >= EDGE && top >= EDGE && left + tip.width <= vw - EDGE && top + tip.height <= vh - EDGE
  const placed = ([side, OPPOSITE[side]] as const).find((s) => fits(beside[s]))
  if (placed) return { ...beside[placed], side: placed }
  return {
    left: x,
    top: within(target.top + GAP, vh - EDGE - tip.height),
    side: 'over'
  }
}

export function TourOverlay(): React.JSX.Element | null {
  const { active, step } = useTour()
  const currentStep = useOnboarding((s) => s.currentStep)
  // A project opened or removed mid-tour changes which steps apply.
  const activeProjectId = useWorkspace((s) => s.activeProjectId)

  useEffect(() => {
    if (!active) return
    const { next, complete } = useOnboarding.getState()
    if (!step) complete()
    else if (step.when && !step.when()) next()
  }, [active, step, activeProjectId])

  if (!active || !step) return null
  return <Spotlight key={currentStep} step={step} />
}

function Spotlight({ step }: { step: TourStep }): React.JSX.Element {
  const tour = useTour()
  const maskRef = useRef<HTMLDivElement>(null)
  const ringRef = useRef<HTMLDivElement>(null)
  const popRef = useRef<HTMLDivElement>(null)

  // Positions go straight to the DOM so that scroll, resize and layout changes never flash.
  useLayoutEffect(() => {
    const mask = maskRef.current
    const ring = ringRef.current
    const pop = popRef.current
    if (!mask || !ring || !pop) return
    if (step.route) useNav.getState().setPage(step.route)
    step.prepare?.()

    let target: HTMLElement | null = null
    let observer: ResizeObserver | undefined
    let frame = 0
    const deadline = performance.now() + TARGET_WAIT_MS

    const update = (): void => {
      const element = document.querySelector<HTMLElement>(step.target)
      if (!element) return
      if (element !== target) {
        observer?.disconnect()
        observer = new ResizeObserver(update)
        observer.observe(element)
        target = element
      }
      // Scroll only for targets outside the window: scrolling the sidebar itself would hide its top.
      const rect = element.getBoundingClientRect()
      if (rect.top < 0 || rect.bottom > window.innerHeight) {
        element.scrollIntoView({ block: 'nearest' })
      }
      const spot = spotlightOf(element)
      mask.style.clipPath = maskClip(spot)
      ring.style.left = `${spot.left}px`
      ring.style.top = `${spot.top}px`
      ring.style.width = `${spot.width}px`
      ring.style.height = `${spot.height}px`
      const at = tooltipPosition(spot, pop.getBoundingClientRect(), step.placement)
      pop.style.left = `${at.left}px`
      pop.style.top = `${at.top}px`
      pop.dataset.side = at.side
    }

    const show = (): void => {
      for (const layer of [mask, ring, pop]) layer.style.visibility = 'visible'
      pop.querySelector<HTMLButtonElement>('.tour-next')?.focus({ preventScroll: true })
    }

    const seek = (): void => {
      update()
      if (target) show()
      else if (performance.now() < deadline) frame = requestAnimationFrame(seek)
      else useOnboarding.getState().next()
    }

    const onKeydown = (e: KeyboardEvent): void => {
      if (e.key !== 'Escape') return
      // Text fields, menus and dialogs keep their own Escape handling.
      const field = (e.target as HTMLElement | null)?.closest(
        'input, textarea, [contenteditable]:not([contenteditable="false"])'
      )
      if (field || document.querySelector('.modal-backdrop, [role="menu"]')) return
      e.preventDefault()
      e.stopPropagation()
      useOnboarding.getState().skip()
    }

    window.addEventListener('resize', update)
    window.addEventListener('keydown', onKeydown, true)
    document.addEventListener('scroll', update, true)
    // A dialog or panel that closes under the spotlight ends its tour instead of leaving it floating.
    const mutations = new MutationObserver(() => {
      if (useOnboarding.getState().active && target && !target.isConnected) {
        useOnboarding.getState().skip()
      }
    })
    mutations.observe(document.body, { childList: true, subtree: true })
    seek()

    return () => {
      cancelAnimationFrame(frame)
      observer?.disconnect()
      mutations.disconnect()
      window.removeEventListener('resize', update)
      window.removeEventListener('keydown', onKeydown, true)
      document.removeEventListener('scroll', update, true)
    }
  }, [step])

  return createPortal(
    <>
      <div ref={maskRef} className="tour-mask" style={hidden} />
      <div ref={ringRef} className="tour-ring" style={hidden} />
      <div ref={popRef} className="tour-pop" style={hidden}>
        <TourTooltip
          step={step}
          position={tour.position}
          total={tour.total}
          hasPrev={tour.hasPrev}
          isLast={tour.isLast}
          onPrevious={tour.previous}
          onNext={tour.isLast ? tour.complete : tour.next}
          onSkip={tour.skip}
        />
      </div>
    </>,
    document.body
  )
}
