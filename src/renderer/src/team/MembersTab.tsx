import { useEffect, useState } from 'react'
import { LogOut, Trash2 } from 'lucide-react'
import {
  ASSIGNABLE_ROLES,
  roleAllows,
  teamName,
  type Team,
  type TeamRole
} from '../../../shared/team'
import { useCloud } from '../stores/cloud'
import { useSettings, useT } from '../stores/settings'
import { useTeam } from '../stores/team'
import { formatTime } from './helpers'
import { RoleBadge } from './RoleBadge'
import { TeamAvatar } from './TeamAvatar'

/** The team's members; managers change roles and remove members here. */
export function MembersTab({ team }: { team: Team }): React.JSX.Element {
  const t = useT()
  const language = useSettings((s) => s.settings.language)
  const members = useTeam((s) => s.members)
  const busy = useTeam((s) => s.busy)
  const loadMembers = useTeam((s) => s.loadMembers)
  const updateMember = useTeam((s) => s.updateMember)
  const removeMember = useTeam((s) => s.removeMember)
  const leave = useTeam((s) => s.leave)
  const user = useCloud((s) => s.status.user)
  const [notice, setNotice] = useState<string | null>(null)

  useEffect(() => {
    void loadMembers(team.id)
  }, [team.id, loadMembers])

  const canManage = roleAllows(team.role, 'member.manage')
  const isOwner = team.role === 'owner'

  const changeRole = async (userId: number, name: string, role: TeamRole): Promise<void> => {
    if (await updateMember(team.id, userId, role)) {
      setNotice(t('team.roleChanged', { name, role: t(`team.role.${role}`) }))
    }
  }

  const remove = async (userId: number, name: string): Promise<void> => {
    if (!window.confirm(t('team.confirmRemoveMember', { name }))) return
    if (await removeMember(team.id, userId)) setNotice(t('team.memberRemoved', { name }))
  }

  const quit = async (): Promise<void> => {
    if (!window.confirm(t('team.confirmLeave', { name: team.name }))) return
    await leave(team.id)
  }

  return (
    <section className="team-tab">
      <div className="team-toolbar">
        <span className="settings-label">{t('team.memberCount', { n: members.length })}</span>
        {!isOwner && (
          <button className="ghost" disabled={busy} onClick={() => void quit()}>
            <LogOut />
            {t('team.leave')}
          </button>
        )}
      </div>
      {notice && (
        <p className="muted" role="status">
          {notice}
        </p>
      )}
      <ul className="branch-list team-members">
        {members.map((member) => {
          const self = user?.id === member.id
          const owner = member.id === team.ownerId
          const managed = canManage && !owner
          return (
            <li key={member.id} className={`branch-card team-member${self ? ' self' : ''}`}>
              <TeamAvatar name={teamName(member)} avatar={member.avatar} />
              <span className="team-member-text">
                <strong>
                  {teamName(member)}
                  {self && <span className="muted-inline"> · {t('team.you')}</span>}
                </strong>
                <span className="team-member-meta">
                  @{member.username} · {member.email}
                </span>
                <span className="team-member-meta">
                  {t('team.joinedAt', { time: formatTime(language, member.joinedAt) })}
                </span>
              </span>
              <span className="row-actions team-member-actions">
                {owner ? (
                  <RoleBadge role="owner" />
                ) : managed ? (
                  <select
                    aria-label={t('team.roleLabel')}
                    value={member.role}
                    disabled={busy}
                    onChange={(e) =>
                      void changeRole(member.id, teamName(member), e.target.value as TeamRole)
                    }
                  >
                    {ASSIGNABLE_ROLES.map((role) => (
                      <option key={role} value={role}>
                        {t(`team.role.${role}`)}
                      </option>
                    ))}
                  </select>
                ) : (
                  <RoleBadge role={member.role} />
                )}
                {managed && (
                  <button
                    className="icon-btn danger"
                    disabled={busy}
                    title={t('team.removeMember')}
                    aria-label={t('team.removeMember')}
                    onClick={() => void remove(member.id, teamName(member))}
                  >
                    <Trash2 />
                  </button>
                )}
              </span>
            </li>
          )
        })}
      </ul>
      <span className="form-hint">{t('team.roleHint')}</span>
    </section>
  )
}
