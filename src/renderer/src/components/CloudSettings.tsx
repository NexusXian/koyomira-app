import {
  Cloud,
  Download,
  LogIn,
  LogOut,
  RefreshCw,
  TriangleAlert,
  Upload,
  UserRound
} from 'lucide-react'
import { useEffect, useState } from 'react'
import { cloudName, useCloud } from '../stores/cloud'
import { useNav } from '../stores/nav'
import { useSettings, useT } from '../stores/settings'

export function CloudSettings(): React.JSX.Element {
  const t = useT()
  const language = useSettings((s) => s.settings.language)
  const status = useCloud((s) => s.status)
  const busy = useCloud((s) => s.busy)
  const storeError = useCloud((s) => s.error)
  const load = useCloud((s) => s.load)
  const logout = useCloud((s) => s.logout)
  const sync = useCloud((s) => s.sync)
  const resolve = useCloud((s) => s.resolve)
  const uploadSettings = useCloud((s) => s.uploadSettings)
  const downloadSettings = useCloud((s) => s.downloadSettings)
  const [notice, setNotice] = useState<string | null>(null)

  useEffect(() => {
    void load()
    return window.api.cloud.onEvent((next) => useCloud.getState().setStatus(next))
  }, [load])

  const working = busy || status.syncing
  const time = (ms: number): string =>
    new Date(ms).toLocaleString(language, {
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit'
    })

  const runSync = async (): Promise<void> => {
    setNotice(null)
    const result = await sync()
    if (result.ok) {
      setNotice(t('cloud.syncDone', { pushed: result.pushed, pulled: result.pulled }))
    } else {
      setNotice(result.error ?? t('cloud.error'))
    }
  }

  const applyCloudVersion = async (
    cloudId: string,
    title: string,
    deleted: boolean
  ): Promise<void> => {
    const message = deleted
      ? t('cloud.confirmUseCloudDeleted', { name: title })
      : t('cloud.confirmUseCloud', { name: title })
    if (!window.confirm(message)) return
    const result = await resolve(cloudId, 'cloud')
    setNotice(result.ok ? t('cloud.conflictResolved') : (result.error ?? t('cloud.error')))
  }

  const keepLocalVersion = async (cloudId: string, title: string): Promise<void> => {
    if (!window.confirm(t('cloud.confirmKeepLocal', { name: title }))) return
    const result = await resolve(cloudId, 'local')
    setNotice(result.ok ? t('cloud.conflictResolved') : (result.error ?? t('cloud.error')))
  }

  const upload = async (): Promise<void> => {
    setNotice(null)
    if (await uploadSettings()) setNotice(t('cloud.settingsUploaded'))
  }

  const download = async (): Promise<void> => {
    setNotice(null)
    if (await downloadSettings()) setNotice(t('cloud.settingsDownloaded'))
  }

  const error = storeError ?? status.error

  return (
    <section className="settings-group" data-tour="settings-cloud">
      <h3>{t('cloud.title')}</h3>

      {status.user ? (
        <>
          <div className="settings-row">
            <span className="settings-text">
              <span className="settings-label">
                <Cloud />
                {t('cloud.signedIn', { name: cloudName(status.user) })}
              </span>
              <span className="settings-hint">{status.user.email}</span>
            </span>
            <div className="row-actions">
              <button onClick={() => useNav.getState().setPage('account')}>
                <UserRound />
                {t('account.title')}
              </button>
              <button disabled={working} onClick={() => void logout()}>
                <LogOut />
                {t('cloud.signOut')}
              </button>
            </div>
          </div>

          <div className="settings-row">
            <span className="settings-text">
              <span className="settings-label">
                <RefreshCw />
                {t('cloud.sync')}
              </span>
              <span className="settings-hint">
                {status.lastSyncAt
                  ? t('cloud.lastSync', { time: time(status.lastSyncAt) })
                  : t('cloud.neverSynced')}
              </span>
              <span className="settings-hint">{t('cloud.syncHint')}</span>
            </span>
            <button className="primary" disabled={working} onClick={() => void runSync()}>
              <RefreshCw className={working ? 'spin' : undefined} />
              {t(working ? 'cloud.syncing' : 'cloud.sync')}
            </button>
          </div>

          <div className="settings-row">
            <span className="settings-text">
              <span className="settings-label">{t('cloud.settings')}</span>
              <span className="settings-hint">{t('cloud.settingsHint')}</span>
            </span>
            <div className="row-actions">
              <button disabled={working} onClick={() => void upload()}>
                <Upload />
                {t('cloud.uploadSettings')}
              </button>
              <button disabled={working} onClick={() => void download()}>
                <Download />
                {t('cloud.downloadSettings')}
              </button>
            </div>
          </div>
        </>
      ) : (
        <div className="settings-row">
          <span className="settings-text">
            <span className="settings-label">
              <LogIn />
              {t('cloud.signInTitle')}
            </span>
            <span className="settings-hint">{t('cloud.signInHint')}</span>
          </span>
          <button className="primary" onClick={() => useNav.getState().setPage('login')}>
            <LogIn />
            {t('account.signIn')}
          </button>
        </div>
      )}

      {status.conflicts.length > 0 && (
        <div className="cloud-conflicts">
          <span className="settings-label">
            <TriangleAlert />
            {t('cloud.conflicts')}
          </span>
          <ul>
            {status.conflicts.map((conflict) => (
              <li key={conflict.cloudId} className="cloud-conflict">
                <span className="cloud-conflict-text">
                  <strong>{conflict.title}</strong>
                  <small>
                    {t(
                      conflict.kind === 'serverDeleted'
                        ? 'cloud.conflict.serverDeleted'
                        : 'cloud.conflict.bothChanged'
                    )}
                  </small>
                </span>
                <div className="row-actions">
                  <button
                    disabled={working}
                    onClick={() =>
                      void applyCloudVersion(
                        conflict.cloudId,
                        conflict.title,
                        conflict.kind === 'serverDeleted'
                      )
                    }
                  >
                    {t('cloud.useCloud')}
                  </button>
                  <button
                    disabled={working}
                    onClick={() => void keepLocalVersion(conflict.cloudId, conflict.title)}
                  >
                    {t('cloud.keepLocal')}
                  </button>
                </div>
              </li>
            ))}
          </ul>
        </div>
      )}

      {(error || notice) && (
        <p className={error ? 'backup-error' : 'muted'} role={error ? 'alert' : 'status'}>
          {error ?? notice}
        </p>
      )}
    </section>
  )
}
