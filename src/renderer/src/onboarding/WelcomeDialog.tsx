import { BookOpen } from 'lucide-react'
import { useEffect } from 'react'
import { useNav } from '../stores/nav'
import { useOnboarding } from '../stores/onboarding'
import { useT } from '../stores/settings'
import { promptNewProject, useWorkspace } from '../stores/workspace'

/** Shown on first launch: create or import a project, or take the tour. */
export function WelcomeDialog(): React.JSX.Element | null {
  const open = useOnboarding((s) => s.welcomeOpen)
  return open ? <WelcomeForm /> : null
}

function WelcomeForm(): React.JSX.Element {
  const t = useT()

  // Listened for on the window: a click on the dialog text moves focus away from its buttons.
  useEffect(() => {
    const onKeydown = (e: KeyboardEvent): void => {
      if (e.key === 'Escape') useOnboarding.getState().closeWelcome()
    }
    window.addEventListener('keydown', onKeydown)
    return () => window.removeEventListener('keydown', onKeydown)
  }, [])

  const close = (): void => useOnboarding.getState().closeWelcome()

  return (
    <div className="modal-backdrop" onMouseDown={close}>
      <div
        className="modal welcome-dialog"
        role="dialog"
        aria-labelledby="welcome-title"
        onMouseDown={(e) => e.stopPropagation()}
      >
        <span className="welcome-icon new">
          <BookOpen />
        </span>
        <h1 id="welcome-title">{t('welcome.title')}</h1>
        <p>{t('welcome.tagline')}</p>
        <div className="welcome-actions">
          <button
            className="primary"
            autoFocus
            onClick={async () => {
              close()
              if (await promptNewProject()) useNav.getState().setPage('script')
            }}
          >
            {t('project.new')}
          </button>
          <button
            className="ghost"
            onClick={async () => {
              close()
              if (await useWorkspace.getState().importProject()) {
                useNav.getState().setPage('script')
              }
            }}
          >
            {t('project.import')}
          </button>
          <button
            className="ghost"
            onClick={() => {
              close()
              useOnboarding.getState().start()
            }}
          >
            {t('welcome.tour')}
          </button>
        </div>
        <button className="welcome-skip" onClick={close}>
          {t('welcome.skip')}
        </button>
      </div>
    </div>
  )
}
