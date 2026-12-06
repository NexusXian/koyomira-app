import { useEffect, useState } from 'react'
import { Link2, Mail, Trash2 } from 'lucide-react'
import type { ID } from '../../../shared/types'
import {
  ASSIGNABLE_ROLES,
  teamName,
  type Team,
  type TeamInvitation,
  type TeamRole
} from '../../../shared/team'
import { copyText } from '../ai/clipboard'
import { useSettings, useT } from '../stores/settings'
import { useTeam } from '../stores/team'
import { formatTime } from './helpers'
import { RoleBadge } from './RoleBadge'

/** Creates invitations by mail or link and lists the team's invitation history. */
export function InvitationsTab({ team }: { team: Team }): React.JSX.Element {
  const t = useT()
  const language = useSettings((s) => s.settings.language)
  const invitations = useTeam((s) => s.invitations)
  const busy = useTeam((s) => s.busy)
  const error = useTeam((s) => s.error)
  const loadInvitations = useTeam((s) => s.loadInvitations)
  const invite = useTeam((s) => s.invite)
  const revokeInvitation = useTeam((s) => s.revokeInvitation)
  const [email, setEmail] = useState('')
  const [role, setRole] = useState<TeamRole>('writer')
  const [link, setLink] = useState<TeamInvitation | null>(null)
  const [notice, setNotice] = useState<string | null>(null)

  useEffect(() => {
    void loadInvitations(team.id)
  }, [team.id, loadInvitations])

  const sendMail = async (): Promise<void> => {
    const created = await invite(team.id, { email: email.trim(), role })
    if (created) {
      setEmail('')
      setLink(null)
      setNotice(t('team.invite.sent', { email: created.email ?? '' }))
      void loadInvitations(team.id)
    }
  }

  const createLink = async (): Promise<void> => {
    const created = await invite(team.id, { role })
    if (created) {
      setLink(created)
      setNotice(t('team.invite.linkCreated'))
      void loadInvitations(team.id)
    }
  }

  const copyLink = async (): Promise<void> => {
    if (!link) return
    const copied = await copyText(link.url || link.token || '')
    if (copied) setNotice(t('team.invite.copied'))
  }

  const revoke = async (invitationId: ID): Promise<void> => {
    if (await revokeInvitation(team.id, invitationId)) setNotice(t('team.invite.revoked'))
  }

  return (
    <section className="team-tab">
      <div className="team-invite-form">
        <div className="cloud-inline">
          <input
            type="email"
            value={email}
            placeholder={t('cloud.email')}
            autoComplete="off"
            maxLength={254}
            onChange={(e) => setEmail(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter' && email.trim()) void sendMail()
            }}
          />
          <select
            aria-label={t('team.roleLabel')}
            value={role}
            onChange={(e) => setRole(e.target.value as TeamRole)}
          >
            {ASSIGNABLE_ROLES.map((item) => (
              <option key={item} value={item}>
                {t(`team.role.${item}`)}
              </option>
            ))}
          </select>
          <button
            className="primary"
            disabled={busy || !email.trim()}
            onClick={() => void sendMail()}
          >
            <Mail />
            {t('team.invite.send')}
          </button>
          <button disabled={busy} onClick={() => void createLink()}>
            <Link2 />
            {t('team.invite.createLink')}
          </button>
        </div>
        <span className="form-hint">{t('team.invite.hint')}</span>
      </div>

      {(error || notice) && (
        <p className={error ? 'backup-error' : 'muted'} role={error ? 'alert' : 'status'}>
          {error ?? notice}
        </p>
      )}

      {link && (
        <div className="team-invite-link">
          <code>{link.url || link.token}</code>
          <button disabled={busy} onClick={() => void copyLink()}>
            {t('team.invite.copy')}
          </button>
          <span className="form-hint">{t('team.invite.linkHint')}</span>
        </div>
      )}

      <ul className="branch-list team-invitations">
        {invitations.map((invitation) => (
          <li key={invitation.id} className={`branch-card team-invitation ${invitation.status}`}>
            <span className="team-invitation-main">
              <strong>{invitation.email ?? t('team.invite.link')}</strong>
              <span className="team-member-meta">
                {t('team.invite.meta', {
                  role: t(`team.role.${invitation.role}`),
                  name: teamName(invitation.invitedBy),
                  time: formatTime(language, invitation.createdAt)
                })}
              </span>
              <span className="team-member-meta">
                {invitation.status === 'pending'
                  ? t('team.invite.expires', { time: formatTime(language, invitation.expiresAt) })
                  : t(`team.invite.status.${invitation.status}`)}
              </span>
            </span>
            <span className="row-actions team-member-actions">
              <RoleBadge role={invitation.role} />
              {invitation.status === 'pending' && (
                <button
                  className="icon-btn danger"
                  disabled={busy}
                  title={t('team.invite.revoke')}
                  aria-label={t('team.invite.revoke')}
                  onClick={() => void revoke(invitation.id)}
                >
                  <Trash2 />
                </button>
              )}
            </span>
          </li>
        ))}
      </ul>
    </section>
  )
}
