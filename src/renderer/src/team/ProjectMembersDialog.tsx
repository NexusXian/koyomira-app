import { useEffect, useState } from 'react'
import { X } from 'lucide-react'
import type { ID } from '../../../shared/types'
import {
  teamName,
  type TeamPermission,
  type TeamProjectMember,
  type TeamProjectRole
} from '../../../shared/team'
import { useT } from '../stores/settings'
import { useTeam } from '../stores/team'
import {
  OVERRIDABLE,
  PERMISSION_GROUPS,
  permissionLabel,
  projectRolePermissions,
  roleLabel
} from './helpers'
import { RoleBadge } from './RoleBadge'
import { TeamAvatar } from './TeamAvatar'

type Mode = 'default' | TeamProjectRole

interface Draft {
  mode: Mode
  perms: TeamPermission[]
}

/** What the member's setting currently is on the server, in the dialog's shape. */
function draftOf(member: TeamProjectMember): Draft {
  if (!member.override) return { mode: 'default', perms: [] }
  return {
    mode: member.override.role,
    perms: member.override.permissions.length
      ? member.override.permissions
      : projectRolePermissions(member.override.role)
  }
}

function sameDraft(a: Draft, b: Draft): boolean {
  return (
    a.mode === b.mode &&
    a.perms.length === b.perms.length &&
    a.perms.every((p) => b.perms.includes(p))
  )
}

/** Sets each member's permissions in one project. */
export function ProjectMembersDialog({
  projectId,
  onClose
}: {
  projectId: ID
  onClose(): void
}): React.JSX.Element {
  const t = useT()
  const members = useTeam((s) => s.projectMembers)
  const busy = useTeam((s) => s.busy)
  const error = useTeam((s) => s.error)
  const loadProjectMembers = useTeam((s) => s.loadProjectMembers)
  const setProjectMember = useTeam((s) => s.setProjectMember)
  const resetProjectMember = useTeam((s) => s.resetProjectMember)
  const [drafts, setDrafts] = useState<Record<number, Draft>>({})
  const [notice, setNotice] = useState<string | null>(null)

  useEffect(() => {
    void loadProjectMembers(projectId).then(() => {
      const list = useTeam.getState().projectMembers
      setDrafts(Object.fromEntries(list.map((member) => [member.id, draftOf(member)])))
    })
  }, [projectId, loadProjectMembers])

  const draft = (member: TeamProjectMember): Draft => drafts[member.id] ?? draftOf(member)

  const setMode = (userId: number, mode: Mode): void => {
    setDrafts((current) => ({
      ...current,
      [userId]:
        mode === 'default' ? { mode, perms: [] } : { mode, perms: projectRolePermissions(mode) }
    }))
  }

  const toggle = (userId: number, perm: TeamPermission, on: boolean): void => {
    setDrafts((current) => {
      const base = current[userId] ?? { mode: 'writer', perms: [] }
      const perms = on ? [...base.perms, perm] : base.perms.filter((item) => item !== perm)
      return { ...current, [userId]: { ...base, perms } }
    })
  }

  const apply = async (member: TeamProjectMember): Promise<void> => {
    const value = draft(member)
    const ok =
      value.mode === 'default'
        ? await resetProjectMember(projectId, member.id)
        : await setProjectMember(projectId, member.id, {
            role: value.mode,
            permissions: value.perms.filter((perm) => OVERRIDABLE.includes(perm))
          })
    if (ok) setNotice(t('team.members.applied', { name: teamName(member) }))
  }

  return (
    <div className="modal-backdrop" onMouseDown={onClose}>
      <div
        className="modal team-dialog team-members-dialog"
        role="dialog"
        aria-label={t('team.projectMembers')}
        onMouseDown={(e) => e.stopPropagation()}
        onKeyDown={(e) => e.key === 'Escape' && onClose()}
      >
        <div className="team-dialog-head">
          <h3 className="modal-title">{t('team.projectMembers')}</h3>
          <button className="icon-btn" onClick={onClose} aria-label={t('common.close')}>
            <X />
          </button>
        </div>
        <span className="form-hint">{t('team.members.hint')}</span>
        {(error || notice) && (
          <p className={error ? 'backup-error' : 'muted'} role={error ? 'alert' : 'status'}>
            {error ?? notice}
          </p>
        )}
        <ul className="branch-list team-members dialog">
          {members.map((member) => {
            const value = draft(member)
            const changed = !sameDraft(value, draftOf(member))
            return (
              <li
                key={member.id}
                className={`branch-card team-member column${changed ? ' changed' : ''}`}
              >
                <div className="team-member-row">
                  <TeamAvatar name={teamName(member)} avatar={member.avatar} />
                  <span className="team-member-text">
                    <strong>{teamName(member)}</strong>
                    <span className="team-member-meta">@{member.username}</span>
                  </span>
                  <span className="row-actions team-member-actions">
                    <RoleBadge role={member.workspaceRole} />
                    <select
                      aria-label={t('team.members.mode')}
                      value={value.mode}
                      disabled={busy}
                      onChange={(e) => setMode(member.id, e.target.value as Mode)}
                    >
                      <option value="default">
                        {t('team.members.modeDefault', {
                          role: t(roleLabel(member.workspaceRole))
                        })}
                      </option>
                      <option value="writer">{t('team.role.writer')}</option>
                      <option value="reviewer">{t('team.role.reviewer')}</option>
                    </select>
                    <button
                      className="primary"
                      disabled={busy || !changed}
                      onClick={() => void apply(member)}
                    >
                      {t('team.members.apply')}
                    </button>
                  </span>
                </div>
                {value.mode !== 'default' && (
                  <div className="team-perm-groups">
                    {PERMISSION_GROUPS.map((group) => (
                      <fieldset key={group.label} className="team-perm-group">
                        <legend>{t(group.label)}</legend>
                        {group.perms.map((perm) => (
                          <label key={perm} className="check-item">
                            <input
                              type="checkbox"
                              checked={value.perms.includes(perm)}
                              onChange={(e) => toggle(member.id, perm, e.target.checked)}
                            />
                            <span>{t(permissionLabel(perm))}</span>
                          </label>
                        ))}
                      </fieldset>
                    ))}
                  </div>
                )}
              </li>
            )
          })}
        </ul>
      </div>
    </div>
  )
}
