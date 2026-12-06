import { useState } from 'react'
import { Link2, LogIn, X } from 'lucide-react'
import type { TeamInvitationPreview } from '../../../shared/team'
import { invitationToken, teamName } from '../../../shared/team'
import { useNav } from '../stores/nav'
import { useTeam } from '../stores/team'
import { useT } from '../stores/settings'
import { RoleBadge } from './RoleBadge'
import { TeamAvatar } from './TeamAvatar'

/** Joins a team with an invitation link or code: the invitation is shown before it is accepted. */
export function JoinTeamDialog({ onClose }: { onClose(): void }): React.JSX.Element {
  const t = useT()
  const busy = useTeam((s) => s.busy)
  const error = useTeam((s) => s.error)
  const clearError = useTeam((s) => s.clearError)
  const previewInvitation = useTeam((s) => s.previewInvitation)
  const acceptInvitation = useTeam((s) => s.acceptInvitation)
  const [value, setValue] = useState('')
  const [preview, setPreview] = useState<TeamInvitationPreview | null>(null)
  const [localError, setLocalError] = useState<string | null>(null)

  const lookUp = async (): Promise<void> => {
    setLocalError(null)
    clearError()
    const token = invitationToken(value)
    if (!token) {
      setLocalError(t('team.joinTokenRequired'))
      return
    }
    setPreview(await previewInvitation(token))
  }

  const join = async (): Promise<void> => {
    clearError()
    const team = await acceptInvitation(invitationToken(value))
    if (team) {
      onClose()
      useNav.getState().setPage('team')
    }
  }

  return (
    <div className="modal-backdrop" onMouseDown={onClose}>
      <div
        className="modal team-dialog"
        role="dialog"
        aria-label={t('team.join')}
        onMouseDown={(e) => e.stopPropagation()}
        onKeyDown={(e) => e.key === 'Escape' && onClose()}
      >
        <div className="team-dialog-head">
          <h3 className="modal-title">{t('team.join')}</h3>
          <button className="icon-btn" onClick={onClose} aria-label={t('common.close')}>
            <X />
          </button>
        </div>
        <label className="form-field">
          <span>{t('team.joinTokenLabel')}</span>
          <input
            value={value}
            placeholder={t('team.joinTokenPlaceholder')}
            spellCheck={false}
            autoFocus
            onChange={(e) => {
              setValue(e.target.value)
              setPreview(null)
            }}
            onKeyDown={(e) => {
              if (e.key === 'Enter') void (preview ? join() : lookUp())
            }}
          />
        </label>

        {preview && (
          <div className={`team-invite-preview ${preview.status !== 'pending' ? 'stale' : ''}`}>
            <TeamAvatar name={preview.workspaceName} avatar={null} size="large" />
            <div className="team-invite-preview-text">
              <strong>{preview.workspaceName}</strong>
              <span>
                {t('team.joinInvitedBy', { name: teamName(preview.invitedBy) })}
                {preview.email ? ` · ${t('team.joinEmailOnly', { email: preview.email })}` : ''}
              </span>
              <RoleBadge role={preview.role} />
              {preview.status !== 'pending' && (
                <span className="field-error">{t(`team.invite.status.${preview.status}`)}</span>
              )}
            </div>
          </div>
        )}

        {(localError || error) && (
          <p className="backup-error" role="alert">
            {localError ?? error}
          </p>
        )}

        <div className="row-actions modal-actions">
          <button onClick={onClose}>{t('common.cancel')}</button>
          {preview ? (
            <button
              className="primary"
              disabled={busy || preview.status !== 'pending'}
              onClick={() => void join()}
            >
              <LogIn />
              {t('team.joinConfirm')}
            </button>
          ) : (
            <button
              className="primary"
              disabled={busy || !value.trim()}
              onClick={() => void lookUp()}
            >
              <Link2 />
              {t('team.joinLookUp')}
            </button>
          )}
        </div>
      </div>
    </div>
  )
}
