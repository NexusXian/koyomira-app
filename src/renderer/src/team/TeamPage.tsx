import { useEffect, useState } from 'react'
import { RefreshCw, X } from 'lucide-react'
import { roleAllows } from '../../../shared/team'
import { useTutorialOffer } from '../onboarding/useTutorialOffer'
import { useNav } from '../stores/nav'
import { useSettings, useT } from '../stores/settings'
import { useTeam, useScopeTeam } from '../stores/team'
import { InvitationsTab } from './InvitationsTab'
import { MembersTab } from './MembersTab'
import { ProjectMembersDialog } from './ProjectMembersDialog'
import { ProjectsTab } from './ProjectsTab'
import { RoleBadge } from './RoleBadge'
import { SettingsTab } from './SettingsTab'
import { TeamAvatar } from './TeamAvatar'
import { formatTime } from './helpers'

type Tab = 'projects' | 'members' | 'invitations' | 'settings'

const TABS: readonly Tab[] = ['projects', 'members', 'invitations', 'settings']

/** The team's home: its projects, members, invitations and settings. */
export function TeamPage({ onClose }: { onClose(): void }): React.JSX.Element {
  const t = useT()
  const language = useSettings((s) => s.settings.language)
  const team = useScopeTeam()
  const load = useTeam((s) => s.load)
  const sync = useTeam((s) => s.sync)
  const status = useTeam((s) => s.status)
  const busy = useTeam((s) => s.busy)
  const [tab, setTab] = useState<Tab>('projects')
  const [membersFor, setMembersFor] = useState<string | null>(null)
  const teamId = team?.id ?? null
  const onTeamPage = useNav((s) => s.page === 'team')
  useTutorialOffer('team', Boolean(team) && onTeamPage)

  useEffect(() => {
    void load()
  }, [load])

  useEffect(() => window.api.team.onEvent((next) => useTeam.setState({ status: next })), [])

  // Entering a team brings its projects in line with the server.
  useEffect(() => {
    if (teamId) void sync()
  }, [teamId, sync])

  if (!team) {
    return (
      <main className="editor empty">
        <div className="team-empty">
          <p className="muted">{t('team.loading')}</p>
          <button className="ghost" onClick={onClose}>
            <X />
            {t('common.close')}
          </button>
        </div>
      </main>
    )
  }

  const working = busy || status.syncing
  const lastSync = status.lastSyncAt
    ? t('team.lastSync', { time: formatTime(language, new Date(status.lastSyncAt).toISOString()) })
    : t('team.neverSynced')
  const tabs = TABS.filter(
    (item) => item !== 'invitations' || roleAllows(team.role, 'member.manage')
  )

  return (
    <main className="editor team-page" data-tour="team-page">
      <div className="editor-head team-head" data-tour="team-head">
        <TeamAvatar name={team.name} avatar={team.avatar} size="large" />
        <h2>{team.name}</h2>
        <RoleBadge role={team.role} />
        <span className="team-counts">
          {t('team.memberCount', { n: team.memberCount })} ·{' '}
          {t('team.projectCount', {
            n: team.projectCount
          })}
        </span>
        <span className="team-sync-state">{lastSync}</span>
        <button className="ghost" disabled={working} onClick={() => void sync()}>
          <RefreshCw className={working ? 'spin' : undefined} />
          {t(working ? 'team.syncing' : 'team.sync')}
        </button>
        <button className="ghost" onClick={onClose}>
          <X />
          {t('common.close')}
        </button>
      </div>
      {team.description && <p className="team-description">{team.description}</p>}
      {status.error && (
        <p className="backup-error" role="alert">
          {status.error}
        </p>
      )}

      <div className="segmented team-tabs" data-tour="team-tabs">
        {tabs.map((item) => (
          <button
            key={item}
            className={tab === item ? 'selected' : ''}
            onClick={() => setTab(item)}
          >
            {t(`team.tab.${item}`)}
          </button>
        ))}
      </div>

      {tab === 'projects' && <ProjectsTab team={team} onMembers={setMembersFor} />}
      {tab === 'members' && <MembersTab team={team} />}
      {tab === 'invitations' && <InvitationsTab team={team} />}
      {tab === 'settings' && <SettingsTab key={team.id} team={team} />}

      {membersFor && (
        <ProjectMembersDialog projectId={membersFor} onClose={() => setMembersFor(null)} />
      )}
    </main>
  )
}
