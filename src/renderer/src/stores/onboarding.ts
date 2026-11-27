import { create } from 'zustand'
import { CURRENT_TOUR_VERSION, type OnboardingSettings } from '../../../shared/settings'
import { TOUR_STEPS, type TourStep } from '../onboarding/tourSteps'
import { useNav, type Page } from './nav'
import { useSettings } from './settings'

interface OnboardingState {
  welcomeOpen: boolean
  active: boolean
  /** Index into TOUR_STEPS; TOUR_STEPS.length once the last step is passed. */
  currentStep: number
  /** Steps whose `when` passes, in tour order. */
  steps: TourStep[]
  showWelcome(): void
  closeWelcome(): void
  start(): void
  next(): void
  previous(): void
  skip(): void
  complete(): void
}

const applies = (step: TourStep): boolean => !step.when || step.when()
const applicableSteps = (): TourStep[] => TOUR_STEPS.filter(applies)

/** First step from `from` on that applies; past the end when there is none. */
function nextShown(from: number): number {
  for (let i = from; i < TOUR_STEPS.length; i++) if (applies(TOUR_STEPS[i])) return i
  return TOUR_STEPS.length
}

function previousShown(from: number): number {
  for (let i = from; i >= 0; i--) if (applies(TOUR_STEPS[i])) return i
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
  currentStep: TOUR_STEPS.length,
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

  start: () => {
    if (!get().active) returnPage = useNav.getState().page
    set({ active: true, currentStep: nextShown(0), steps: applicableSteps() })
  },

  next: () => set((s) => ({ currentStep: nextShown(s.currentStep + 1), steps: applicableSteps() })),

  previous: () =>
    set((s) => ({ currentStep: previousShown(s.currentStep - 1), steps: applicableSteps() })),

  skip: () => {
    set({ active: false })
    finish({ dismissedTourVersion: CURRENT_TOUR_VERSION })
  },

  complete: () => {
    set({ active: false })
    finish({ completedTourVersion: CURRENT_TOUR_VERSION })
  }
}))
