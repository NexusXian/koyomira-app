import { useEffect, useRef, useState } from 'react'
import { Crown, LogOut, Save, Trash2 } from 'lucide-react'
import { roleAllows, type Team } from '../../../shared/team'
import { CloudAvatar } from '../components/CloudAvatar'
import { useT } from '../stores/settings'
import { useTeam } from '../stores/team'
import { fileToAvatar } from '../utils/image'

/** The team's avatar, name and description, the ownership handover, and leaving or deleting it. */
export function SettingsTab({ team }: { team: Team }): React.JSX.Element {
  const t = useT()
  const members = useTeam((s) => s.members)
  const busy = useTeam((s) => s.busy)
  const error = useTeam((s) => s.error)
  const clearError = useTeam((s) => s.clearError)
  const loadMembers = useTeam((s) => s.loadMembers)
  const update = useTeam((s) => s.update)
  const transfer = useTeam((s) => s.transfer)
  const leave = useTeam((s) => s.leave)
  const remove = useTeam((s) => s.remove)
  const [name, setName] = useState(team.name)
  const [description, setDescription] = useState(team.description)
  const [avatar, setAvatar] = useState<string | null>(team.avatar)
  const [imageError, setImageError] = useState(false)
  const [heir, setHeir] = useState<number | ''>('')
  const [notice, setNotice] = useState<string | null>(null)
  const fileRef = useRef<HTMLInputElement>(null)

  useEffect(() => {
    if (team.role === 'owner') void loadMembers(team.id)
  }, [team.id, team.role, loadMembers])

  const canUpdate = roleAllows(team.role, 'workspace.update')
  const isOwner = team.role === 'owner'
  const others = members.filter((member) => member.id !== team.ownerId)

  const save = async (): Promise<void> => {
    clearError()
    if (
      await update(team.id, {
        name: name.trim(),
        description,
        ...(avatar !== team.avatar ? { avatar } : {})
      })
    ) {
      setNotice(t('team.saved'))
    }
  }

  const pickAvatar = async (e: React.ChangeEvent<HTMLInputElement>): Promise<void> => {
    const file = e.target.files?.[0]
    e.target.value = ''
    if (!file) return
    try {
      setAvatar(await fileToAvatar(file))
      setImageError(false)
    } catch {
      setImageError(true)
    }
  }

  const handOver = async (): Promise<void> => {
    if (!heir) return
    const member = members.find((item) => item.id === heir)
    if (
      !window.confirm(
        t('team.confirmTransfer', { name: member?.nickname || member?.username || '' })
      )
    ) {
      return
    }
    clearError()
    if (await transfer(team.id, heir)) setNotice(t('team.transferred'))
  }

  const quit = async (): Promise<void> => {
    if (!window.confirm(t('team.confirmLeave', { name: team.name }))) return
    await leave(team.id)
  }

  const destroy = async (): Promise<void> => {
    if (!window.confirm(t('team.confirmDeleteTeam', { name: team.name }))) return
    clearError()
    await remove(team.id)
  }

  return (
    <section className="team-tab">
      <section className="settings-group">
        <h3>{t('team.settings.general')}</h3>
        <div className="settings-row column">
          <span className="settings-label">{t('team.settings.avatar')}</span>
          <div className="cloud-profile">
            <button
              type="button"
              className="cloud-avatar"
              disabled={!canUpdate || busy}
              title={t(avatar ? 'cloud.changeAvatar' : 'cloud.uploadAvatar')}
              aria-label={t(avatar ? 'cloud.changeAvatar' : 'cloud.uploadAvatar')}
              onClick={() => fileRef.current?.click()}
            >
              <CloudAvatar name={name.trim() || team.name} avatar={avatar} />
            </button>
            {avatar && canUpdate && (
              <button
                type="button"
                className="ghost danger"
                disabled={busy}
                onClick={() => setAvatar(null)}
              >
                <Trash2 />
                {t('cloud.removeAvatar')}
              </button>
            )}
          </div>
          <input
            ref={fileRef}
            type="file"
            accept="image/png,image/jpeg,image/webp,image/gif"
            hidden
            onChange={(e) => void pickAvatar(e)}
          />
          {imageError && <span className="field-error">{t('character.imageError')}</span>}
          <label className="settings-label" htmlFor="team-name">
            {t('team.settings.name')}
          </label>
          <input
            id="team-name"
            value={name}
            maxLength={100}
            disabled={!canUpdate}
            onChange={(e) => setName(e.target.value)}
          />
          <label className="settings-label" htmlFor="team-description">
            {t('team.settings.description')}
          </label>
          <textarea
            id="team-description"
            value={description}
            rows={3}
            maxLength={2000}
            disabled={!canUpdate}
            onChange={(e) => setDescription(e.target.value)}
          />
          {canUpdate && (
            <div className="row-actions">
              <button
                className="primary"
                disabled={
                  busy ||
                  !name.trim() ||
                  (name === team.name && description === team.description && avatar === team.avatar)
                }
                onClick={() => void save()}
              >
                <Save />
                {t('common.save')}
              </button>
            </div>
          )}
        </div>
      </section>

      {isOwner && (
        <section className="settings-group">
          <h3>{t('team.settings.ownership')}</h3>
          <div className="settings-row">
            <span className="settings-text">
              <span className="settings-label">
                <Crown />
                {t('team.settings.transfer')}
              </span>
              <span className="settings-hint">{t('team.settings.transferHint')}</span>
            </span>
            <div className="cloud-inline">
              <select
                aria-label={t('team.settings.heir')}
                value={heir}
                onChange={(e) => setHeir(e.target.value ? Number(e.target.value) : '')}
              >
                <option value="">{t('team.settings.pickHeir')}</option>
                {others.map((member) => (
                  <option key={member.id} value={member.id}>
                    {member.nickname || member.username}
                  </option>
                ))}
              </select>
              <button disabled={busy || !heir} onClick={() => void handOver()}>
                {t('team.settings.transferNow')}
              </button>
            </div>
          </div>
        </section>
      )}

      <section className="settings-group">
        <h3>{t('team.settings.danger')}</h3>
        <div className="settings-row">
          <span className="settings-text">
            <span className="settings-label">
              {isOwner ? <Trash2 /> : <LogOut />}
              {isOwner ? t('team.settings.delete') : t('team.leave')}
            </span>
            <span className="settings-hint">
              {isOwner ? t('team.settings.deleteHint') : t('team.leaveHint')}
            </span>
          </span>
          {isOwner ? (
            <button className="danger" disabled={busy} onClick={() => void destroy()}>
              <Trash2 />
              {t('common.delete')}
            </button>
          ) : (
            <button className="danger" disabled={busy} onClick={() => void quit()}>
              <LogOut />
              {t('team.leave')}
            </button>
          )}
        </div>
      </section>

      {(error || notice) && (
        <p className={error ? 'backup-error' : 'muted'} role={error ? 'alert' : 'status'}>
          {error ?? notice}
        </p>
      )}
    </section>
  )
}
