import { CircleQuestionMark, MousePointerClick } from 'lucide-react'
import { useOnboarding } from '../stores/onboarding'
import { useT } from '../stores/settings'
import { MenuButton } from './Menu'

/** Help entry in the sidebar footer. */
export function HelpButton(): React.JSX.Element {
  const t = useT()
  return (
    <MenuButton
      className="icon-btn help-btn"
      title={t('help.open')}
      align="end"
      items={[
        {
          key: 'tour',
          label: t('tour.replay'),
          icon: <MousePointerClick />,
          onSelect: () => useOnboarding.getState().start()
        }
      ]}
    >
      <CircleQuestionMark />
    </MenuButton>
  )
}
