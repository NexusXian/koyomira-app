import { useEffect } from 'react'
import { useOnboarding } from '../stores/onboarding'
import type { TourId } from './tourSteps'

/** Offers a feature tour the first time that feature is opened, unless it was already seen. */
export function useTutorialOffer(id: TourId, active = true): void {
  useEffect(() => {
    if (active) useOnboarding.getState().offer(id)
  }, [id, active])
}
