import { TourOverlay } from './TourOverlay'
import { WelcomeDialog } from './WelcomeDialog'

/** Adds the first-launch welcome dialog and the spotlight tour to the workspace. */
export function OnboardingProvider({ children }: { children: React.ReactNode }): React.JSX.Element {
  return (
    <>
      {/* Rendered first so the app's own name prompt stacks above the welcome. */}
      <WelcomeDialog />
      <TourOverlay />
      {children}
    </>
  )
}
