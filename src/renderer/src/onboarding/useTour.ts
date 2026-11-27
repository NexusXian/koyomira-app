import { useOnboarding } from '../stores/onboarding'
import { TOURS, type TourStep } from './tourSteps'

/** The current tour step, where it sits among the steps that apply, and how to move on. */
export function useTour(): {
  active: boolean
  step: TourStep | undefined
  position: number
  total: number
  hasPrev: boolean
  isLast: boolean
  next(): void
  previous(): void
  skip(): void
  complete(): void
} {
  const active = useOnboarding((s) => s.active)
  const tourId = useOnboarding((s) => s.tourId)
  const currentStep = useOnboarding((s) => s.currentStep)
  const steps = useOnboarding((s) => s.steps)
  const next = useOnboarding((s) => s.next)
  const previous = useOnboarding((s) => s.previous)
  const skip = useOnboarding((s) => s.skip)
  const complete = useOnboarding((s) => s.complete)

  const tour = TOURS[tourId]
  const step = currentStep < tour.length ? tour[currentStep] : undefined
  const position = step ? steps.indexOf(step) + 1 : 0
  return {
    active,
    step,
    position,
    total: steps.length,
    hasPrev: position > 1,
    isLast: position === steps.length,
    next,
    previous,
    skip,
    complete
  }
}
