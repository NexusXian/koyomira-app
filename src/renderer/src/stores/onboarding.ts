import { create } from 'zustand'
import { CURRENT_TOUR_VERSION, type OnboardingSettings } from '../../../shared/settings'
import { TOURS, type TourId, type TourStep } from '../onboarding/tourSteps'
import { useNav, type Page } from './nav'
import { useSettings } from './settings'

interface OnboardingState {
  welcomeOpen: boolean
  active: boolean
  tourId: TourId
  /** Index into the current tour's steps; its length once the last step is passed. */
  currentStep: number
  /** Steps of the current tour whose `when` passes, in tour order. */
  steps: TourStep[]
  showWelcome(): void
  closeWelcome(): void
  start(id?: TourId): void
  /** Starts a feature tour the first time its feature opens; does nothing once seen. */
  offer(id: TourId): void
  next(): void
  previous(): void
  skip(): void
  complete(): void
}

const applies = (step: TourStep): boolean => !step.when || step.when()
const applicableSteps = (id: TourId): TourStep[] => TOURS[id].filter(applies)

/** First step from `from` on that applies; past the end when there is none. */
function nextShown(id: TourId, from: number): number {
  for (let i = from; i < TOURS[id].length; i++) if (applies(TOURS[id][i])) return i
  return TOURS[id].length
}

function previousShown(id: TourId, from: number): number {
  for (let i = from; i >= 0; i--) if (applies(TOURS[id][i])) return i
  return 0
}

/** Page shown before the tour; the tour ends back on it. */
let returnPage: Page = 'script'

/** Only closing the welcome, finishing and skipping are written to settings.json. */
function record(patch: Partial<OnboardingSettings>): void {
  void useSettings.getState().update({ onboarding: patch })
}

function finish(patch: Partial<OnboardingSettings>): void {
  useNav.getState().setPage(returnPage)
  record(patch)
}

export const useOnboarding = create<OnboardingState>((set, get) => ({
  welcomeOpen: false,
  active: false,
  tourId: 'basics',
  currentStep: TOURS.basics.length,
  steps: [],

  showWelcome: () => {
    if (useSettings.getState().settings.onboarding.welcomeVersion < CURRENT_TOUR_VERSION) {
      set({ welcomeOpen: true })
    }
  },

  closeWelcome: () => {
    set({ welcomeOpen: false })
    record({ welcomeVersion: CURRENT_TOUR_VERSION })
  },

  start: (id = 'basics') => {
    if (!get().active) returnPage = useNav.getState().page
    const { onboarding } = useSettings.getState().settings
    if (!onboarding.seenTours.includes(id)) {
      record({ seenTours: [...onboarding.seenTours, id] })
    }
    set({
      active: true,
      tourId: id,
      currentStep: nextShown(id, 0),
      steps: applicableSteps(id)
    })
  },

  offer: (id) => {
    if (get().active || get().welcomeOpen) return
    if (applicableSteps(id).length === 0) return
    if (useSettings.getState().settings.onboarding.seenTours.includes(id)) return
    get().start(id)
  },

  next: () =>
    set((s) => ({
      currentStep: nextShown(s.tourId, s.currentStep + 1),
      steps: applicableSteps(s.tourId)
    })),

  previous: () =>
    set((s) => ({
      currentStep: previousShown(s.tourId, s.currentStep - 1),
      steps: applicableSteps(s.tourId)
    })),

  skip: () => {
    set({ active: false })
    finish({ dismissedTourVersion: CURRENT_TOUR_VERSION })
  },

  complete: () => {
    set({ active: false })
    finish({ completedTourVersion: CURRENT_TOUR_VERSION })
  }
}))
