import { Trash2 } from 'lucide-react'
import { useRef, useState } from 'react'
import type { CloudUser } from '../../../shared/cloud'
import { cloudName, useCloud } from '../stores/cloud'
import { useT } from '../stores/settings'
import { fileToAvatar } from '../utils/image'
import { CloudAvatar } from './CloudAvatar'

export function CloudProfile({
  user,
  disabled,
  onSaved
}: {
  user: CloudUser
  disabled: boolean
  onSaved(): void
}): React.JSX.Element {
  const t = useT()
  const updateProfile = useCloud((s) => s.updateProfile)
  const [nickname, setNickname] = useState(user.nickname ?? '')
  const [avatar, setAvatar] = useState<string | null>(user.avatar)
  const [imageError, setImageError] = useState(false)
  const fileRef = useRef<HTMLInputElement>(null)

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

  const save = async (): Promise<void> => {
    if (!(await updateProfile({ nickname: nickname.trim(), avatar }))) return
    const saved = useCloud.getState().status.user
    if (!saved) return
    setNickname(saved.nickname ?? '')
    setAvatar(saved.avatar)
    onSaved()
  }

  return (
    <div className="settings-row column">
      <label className="settings-label" htmlFor="cloud-nickname">
        {t('cloud.profile')}
      </label>
      <div className="cloud-profile">
        <button
          type="button"
          className="cloud-avatar"
          disabled={disabled}
          title={t(avatar ? 'cloud.changeAvatar' : 'cloud.uploadAvatar')}
          aria-label={t(avatar ? 'cloud.changeAvatar' : 'cloud.uploadAvatar')}
          onClick={() => fileRef.current?.click()}
        >
          <CloudAvatar name={nickname.trim() || cloudName(user)} avatar={avatar} />
        </button>
        <input
          id="cloud-nickname"
          value={nickname}
          placeholder={cloudName(user)}
          maxLength={50}
          onChange={(event) => setNickname(event.target.value)}
          onKeyDown={(event) => {
            if (event.key === 'Enter') void save()
          }}
        />
        <button className="primary" disabled={disabled} onClick={() => void save()}>
          {t('cloud.saveProfile')}
        </button>
        {avatar && (
          <button
            type="button"
            className="ghost danger"
            disabled={disabled}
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
      <span className="form-hint">{t('cloud.profileHint')}</span>
    </div>
  )
}
