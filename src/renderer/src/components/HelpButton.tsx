import { CircleQuestionMark, MousePointerClick, Sparkles } from 'lucide-react'
import { useOnboarding } from '../stores/onboarding'
import { useT } from '../stores/settings'
import { useWorkspace } from '../stores/workspace'
import { MenuButton } from './Menu'

/** Help entry in the sidebar footer. */
export function HelpButton(): React.JSX.Element {
  const t = useT()
  const hasProject = useWorkspace((s) => Boolean(s.activeProjectId))
  return (
    <MenuButton
      className="icon-btn help-btn"
      title={t('help.open')}
      align="end"
      items={[
        {
          key: 'basics',
          label: t('tour.replay'),
          icon: <MousePointerClick />,
          onSelect: () => useOnboarding.getState().start('basics')
        },
        ...(hasProject
          ? [
              {
                key: 'features',
                label: t('tour.features'),
                icon: <Sparkles />,
                onSelect: () => useOnboarding.getState().start('features')
              }
            ]
          : [])
      ]}
    >
      <CircleQuestionMark />
    </MenuButton>
  )
}
