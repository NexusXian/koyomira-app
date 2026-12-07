import {
  Bot,
  CircleQuestionMark,
  Cloud,
  Download,
  Feather,
  GitBranch,
  MousePointerClick,
  Settings,
  Sparkles,
  Users
} from 'lucide-react'
import { useOnboarding } from '../stores/onboarding'
import { useOverlays } from '../stores/overlays'
import { useT } from '../stores/settings'
import { useTeam } from '../stores/team'
import { useWorkspace } from '../stores/workspace'
import { MenuButton, type MenuItem } from './Menu'

/** Help entry in the sidebar footer. */
export function HelpButton(): React.JSX.Element {
  const t = useT()
  const hasProject = useWorkspace((s) => Boolean(s.activeProjectId))
  const inTeam = useTeam((s) => Boolean(s.scope))
  const start = useOnboarding((s) => s.start)
  const items: MenuItem[] = [
    {
      key: 'basics',
      label: t('tour.replay'),
      icon: <MousePointerClick />,
      onSelect: () => start('basics')
    },
    ...(hasProject
      ? [
          {
            key: 'features',
            label: t('tour.features'),
            icon: <Sparkles />,
            onSelect: () => start('features')
          },
          {
            key: 'assistant',
            label: t('tour.assistant'),
            icon: <Feather />,
            onSelect: () => start('assistant')
          },
          {
            key: 'ai',
            label: t('tour.ai'),
            icon: <Bot />,
            onSelect: () => start('ai')
          },
          {
            key: 'branch',
            label: t('tour.branch'),
            icon: <GitBranch />,
            onSelect: () => {
              useOverlays.getState().setBranchOpen(true)
              start('branch')
            }
          },
          {
            key: 'export',
            label: t('tour.export'),
            icon: <Download />,
            onSelect: () => {
              useOverlays.getState().setExportOpen(true)
              start('export')
            }
          }
        ]
      : []),
    {
      key: 'settings',
      label: t('tour.settings'),
      icon: <Settings />,
      onSelect: () => start('settings')
    },
    {
      key: 'cloud',
      label: t('tour.cloud'),
      icon: <Cloud />,
      onSelect: () => start('cloud')
    },
    ...(inTeam
      ? [
          {
            key: 'team',
            label: t('tour.team'),
            icon: <Users />,
            onSelect: () => start('team')
          }
        ]
      : [])
  ]
  return (
    <MenuButton className="icon-btn help-btn" title={t('help.open')} align="end" items={items}>
      <CircleQuestionMark />
    </MenuButton>
  )
}
