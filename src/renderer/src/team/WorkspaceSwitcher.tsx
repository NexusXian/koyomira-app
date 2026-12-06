import { useState } from 'react'
import { BookOpen, ChevronDown, Link2, LogIn, Plus } from 'lucide-react'
import type { ID } from '../../../shared/types'
import type { Team } from '../../../shared/team'
import { CloudAvatar } from '../components/CloudAvatar'
import { MenuButton, type MenuItem } from '../components/Menu'
import { cloudName, useCloud } from '../stores/cloud'
import { useNav } from '../stores/nav'
import { askText } from '../stores/prompt'
import { useT } from '../stores/settings'
import { useTeam } from '../stores/team'
import { JoinTeamDialog } from './JoinTeamDialog'
import { RoleBadge } from './RoleBadge'

/** The scope selector above the project list: the personal space or one of the user's teams. */
export function WorkspaceSwitcher({ onOpen }: { onOpen(): void }): React.JSX.Element {
  const t = useT()
  const scope = useTeam((s) => s.scope)
  const workspaces = useTeam((s) => s.workspaces)
  const setScope = useTeam((s) => s.setScope)
  const create = useTeam((s) => s.create)
  const user = useCloud((s) => s.status.user)
  const [joinOpen, setJoinOpen] = useState(false)
  const team = workspaces.find((item) => item.id === scope)

  const select = (id: ID | null): void => {
    setScope(id)
    onOpen()
    useNav.getState().setPage(id ? 'team' : 'script')
  }

  const createTeam = async (): Promise<void> => {
    const name = await askText(t('team.createPrompt'))
    if (!name) return
    const created = await create({ name })
    if (created) useNav.getState().setPage('team')
  }

  const personalItem: MenuItem = {
    key: 'personal',
    label: t('team.personal'),
    description: t('team.personalDesc'),
    icon: user ? (
      <span className="menu-avatar">
        <CloudAvatar name={cloudName(user)} avatar={user.avatar} />
      </span>
    ) : (
      <BookOpen />
    ),
    onSelect: () => select(null)
  }

  const teamItem = (item: Team): MenuItem => ({
    key: item.id,
    label: item.name,
    description: t('team.switcherDesc', {
      role: t(`team.role.${item.role}`),
      n: item.memberCount
    }),
    icon: (
      <span className="menu-avatar">
        <CloudAvatar name={item.name} avatar={item.avatar} />
      </span>
    ),
    onSelect: () => select(item.id)
  })

  // The current scope leads the list so the focused first item matches the selection.
  const ordered = team
    ? [
        teamItem(team),
        personalItem,
        ...workspaces.filter((item) => item.id !== team.id).map(teamItem)
      ]
    : [personalItem, ...workspaces.map(teamItem)]

  const items: MenuItem[] = [
    ...ordered,
    ...(user
      ? [
          {
            key: 'create',
            label: t('team.create'),
            description: t('team.createDesc'),
            icon: <Plus />,
            onSelect: createTeam
          },
          {
            key: 'join',
            label: t('team.join'),
            description: t('team.joinDesc'),
            icon: <Link2 />,
            onSelect: () => setJoinOpen(true)
          }
        ]
      : [
          {
            key: 'signin',
            label: t('team.signInFirst'),
            description: t('team.signInFirstDesc'),
            icon: <LogIn />,
            onSelect: () => useNav.getState().setPage('login')
          }
        ])
  ]

  return (
    <section className="team-switcher" data-tour="workspace-switcher">
      <MenuButton className="team-switcher-btn" title={t('team.switcher')} items={items}>
        <span className="team-switcher-icon" aria-hidden>
          {team ? (
            <CloudAvatar name={team.name} avatar={team.avatar} />
          ) : user ? (
            <CloudAvatar name={cloudName(user)} avatar={user.avatar} />
          ) : (
            <BookOpen />
          )}
        </span>
        <span className="team-switcher-text">
          <span className="team-switcher-name">{team?.name ?? t('team.personal')}</span>
          {team ? (
            <RoleBadge role={team.role} />
          ) : (
            <span className="team-switcher-hint">{t('team.personalHint')}</span>
          )}
        </span>
        <ChevronDown className="team-switcher-chevron" />
      </MenuButton>
      {joinOpen && <JoinTeamDialog onClose={() => setJoinOpen(false)} />}
    </section>
  )
}
