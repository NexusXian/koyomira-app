import {
  Cloud,
  Download,
  LogIn,
  LogOut,
  RefreshCw,
  Server,
  TriangleAlert,
  Upload,
  UserPlus
} from 'lucide-react'
import { useEffect, useState } from 'react'
import { CloudProfile } from './CloudProfile'
import { cloudName, useCloud } from '../stores/cloud'
import { useSettings, useT } from '../stores/settings'

export function CloudSettings(): React.JSX.Element {
  const t = useT()
  const language = useSettings((s) => s.settings.language)
  const status = useCloud((s) => s.status)
  const busy = useCloud((s) => s.busy)
  const storeError = useCloud((s) => s.error)
  const load = useCloud((s) => s.load)
  const configure = useCloud((s) => s.configure)
  const login = useCloud((s) => s.login)
  const register = useCloud((s) => s.register)
  const registerCode = useCloud((s) => s.registerCode)
  const logout = useCloud((s) => s.logout)
  const sync = useCloud((s) => s.sync)
  const resolve = useCloud((s) => s.resolve)
  const uploadSettings = useCloud((s) => s.uploadSettings)
  const downloadSettings = useCloud((s) => s.downloadSettings)
  const [baseUrl, setBaseUrl] = useState<string | null>(null)
  const [mode, setMode] = useState<'login' | 'register'>('login')
  const [account, setAccount] = useState('')
  const [password, setPassword] = useState('')
  const [username, setUsername] = useState('')
  const [email, setEmail] = useState('')
  const [confirm, setConfirm] = useState('')
  const [code, setCode] = useState('')
  const [formError, setFormError] = useState<string | null>(null)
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

  const saveServer = async (): Promise<void> => {
    setNotice(null)
    if (await configure(baseUrl ?? status.baseUrl)) {
      setBaseUrl(null)
      setNotice(t('cloud.saved'))
    }
  }

  const signIn = async (): Promise<void> => {
    setNotice(null)
    setFormError(null)
    if (!account.trim() || !password) return
    if (await login(account.trim(), password)) {
      setPassword('')
      setNotice(null)
    }
  }

  const switchMode = (next: 'login' | 'register'): void => {
    setMode(next)
    setFormError(null)
    setNotice(null)
  }

  const sendCode = async (): Promise<void> => {
    setNotice(null)
    setFormError(null)
    if (!email.trim()) {
      setFormError(t('cloud.emailRequired'))
      return
    }
    const result = await registerCode(email.trim())
    if (result.ok) setNotice(t('cloud.codeSent'))
    else setFormError(result.error ?? t('cloud.error'))
  }

  const createAccount = async (): Promise<void> => {
    setNotice(null)
    setFormError(null)
    if (!username.trim() || !email.trim()) {
      setFormError(t('cloud.registerFields'))
      return
    }
    if (password.length < 8) {
      setFormError(t('cloud.passwordShort'))
      return
    }
    if (password !== confirm) {
      setFormError(t('cloud.passwordMismatch'))
      return
    }
    if (!code.trim()) {
      setFormError(t('cloud.codeRequired'))
      return
    }
    if (
      await register({
        username: username.trim(),
        email: email.trim(),
        password,
        confirmPassword: confirm,
        code: code.trim()
      })
    ) {
      setPassword('')
      setConfirm('')
      setCode('')
      setMode('login')
      setNotice(null)
    }
  }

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
    <section className="settings-group">
      <h3>{t('cloud.title')}</h3>
      <div className="settings-row column">
        <label className="settings-label" htmlFor="cloud-server">
          <Server />
          {t('cloud.server')}
        </label>
        <div className="cloud-inline">
          <input
            id="cloud-server"
            value={baseUrl ?? status.baseUrl}
            placeholder="http://localhost:8080"
            spellCheck={false}
            onChange={(event) => setBaseUrl(event.target.value)}
            onKeyDown={(event) => {
              if (event.key === 'Enter') void saveServer()
            }}
          />
          <button disabled={working} onClick={() => void saveServer()}>
            {t('cloud.saveServer')}
          </button>
        </div>
        <span className="form-hint">{t('cloud.serverHint')}</span>
      </div>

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
            <button disabled={working} onClick={() => void logout()}>
              <LogOut />
              {t('cloud.signOut')}
            </button>
          </div>

          <CloudProfile
            key={status.user.id}
            user={status.user}
            disabled={working}
            onSaved={() => setNotice(t('cloud.profileSaved'))}
          />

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
        <div className="settings-row column">
          <div className="segmented cloud-auth-tabs">
            <button
              type="button"
              className={mode === 'login' ? 'selected' : ''}
              onClick={() => switchMode('login')}
            >
              {t('cloud.signIn')}
            </button>
            <button
              type="button"
              className={mode === 'register' ? 'selected' : ''}
              onClick={() => switchMode('register')}
            >
              {t('cloud.createAccount')}
            </button>
          </div>

          {mode === 'login' ? (
            <>
              <span className="settings-label">
                <LogIn />
                {t('cloud.signInTitle')}
              </span>
              <div className="cloud-inline">
                <input
                  value={account}
                  placeholder={t('cloud.account')}
                  autoComplete="username"
                  onChange={(event) => setAccount(event.target.value)}
                />
                <input
                  type="password"
                  value={password}
                  placeholder={t('cloud.password')}
                  autoComplete="current-password"
                  onChange={(event) => setPassword(event.target.value)}
                  onKeyDown={(event) => {
                    if (event.key === 'Enter') void signIn()
                  }}
                />
                <button
                  className="primary"
                  disabled={working || !account.trim() || !password}
                  onClick={() => void signIn()}
                >
                  <LogIn />
                  {t(working ? 'cloud.signingIn' : 'cloud.signIn')}
                </button>
              </div>
              <span className="form-hint">{t('cloud.signInHint')}</span>
            </>
          ) : (
            <>
              <span className="settings-label">
                <UserPlus />
                {t('cloud.registerTitle')}
              </span>
              <div className="cloud-inline">
                <input
                  value={username}
                  placeholder={t('cloud.username')}
                  autoComplete="username"
                  maxLength={50}
                  onChange={(event) => setUsername(event.target.value)}
                />
                <input
                  type="email"
                  value={email}
                  placeholder={t('cloud.email')}
                  autoComplete="email"
                  maxLength={254}
                  onChange={(event) => setEmail(event.target.value)}
                />
              </div>
              <div className="cloud-inline">
                <input
                  type="password"
                  value={password}
                  placeholder={t('cloud.password')}
                  autoComplete="new-password"
                  maxLength={72}
                  onChange={(event) => setPassword(event.target.value)}
                />
                <input
                  type="password"
                  value={confirm}
                  placeholder={t('cloud.confirmPassword')}
                  autoComplete="new-password"
                  maxLength={72}
                  onChange={(event) => setConfirm(event.target.value)}
                />
              </div>
              <div className="cloud-inline">
                <input
                  value={code}
                  placeholder={t('cloud.code')}
                  inputMode="numeric"
                  maxLength={6}
                  onChange={(event) => setCode(event.target.value)}
                />
                <button disabled={working || !email.trim()} onClick={() => void sendCode()}>
                  {t('cloud.sendCode')}
                </button>
                <button
                  className="primary"
                  disabled={working || !username.trim() || !email.trim() || !password || !code}
                  onClick={() => void createAccount()}
                >
                  <UserPlus />
                  {t(working ? 'cloud.creating' : 'cloud.createAccount')}
                </button>
              </div>
              <span className="form-hint">{t('cloud.registerHint')}</span>
            </>
          )}

          {formError && (
            <p className="backup-error" role="alert">
              {formError}
            </p>
          )}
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
