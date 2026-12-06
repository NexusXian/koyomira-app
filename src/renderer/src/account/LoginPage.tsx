import { Feather, LogIn, UserPlus, X } from 'lucide-react'
import { useState } from 'react'
import { useCloud } from '../stores/cloud'
import { useT } from '../stores/settings'

/** The dedicated sign-in page: log in or register against the Koyomira server. */
export function LoginPage({
  onClose,
  onDone
}: {
  onClose(): void
  onDone(): void
}): React.JSX.Element {
  const t = useT()
  const status = useCloud((s) => s.status)
  const busy = useCloud((s) => s.busy)
  const storeError = useCloud((s) => s.error)
  const clearError = useCloud((s) => s.clearError)
  const login = useCloud((s) => s.login)
  const register = useCloud((s) => s.register)
  const registerCode = useCloud((s) => s.registerCode)
  const [mode, setMode] = useState<'login' | 'register'>('login')
  const [account, setAccount] = useState('')
  const [password, setPassword] = useState('')
  const [username, setUsername] = useState('')
  const [email, setEmail] = useState('')
  const [confirm, setConfirm] = useState('')
  const [code, setCode] = useState('')
  const [formError, setFormError] = useState<string | null>(null)
  const [notice, setNotice] = useState<string | null>(null)
  const [attempted, setAttempted] = useState(false)
  const working = busy || status.syncing

  const switchMode = (next: 'login' | 'register'): void => {
    setMode(next)
    setFormError(null)
    setNotice(null)
    setAttempted(false)
    clearError()
  }

  const signIn = async (): Promise<void> => {
    setNotice(null)
    setFormError(null)
    setAttempted(true)
    clearError()
    if (!account.trim() || !password) return
    if (await login(account.trim(), password)) onDone()
  }

  const sendCode = async (): Promise<void> => {
    setNotice(null)
    setFormError(null)
    setAttempted(true)
    clearError()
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
    setAttempted(true)
    clearError()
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
    const created = await register({
      username: username.trim(),
      email: email.trim(),
      password,
      confirmPassword: confirm,
      code: code.trim()
    })
    if (!created) return
    setPassword('')
    setConfirm('')
    setCode('')
    onDone()
  }

  const error = formError ?? (attempted ? storeError : null)

  return (
    <main className="login-page">
      <div className="drag-region login-drag" />
      <div className="login-brand">
        <span className="login-logo">
          <Feather />
        </span>
        <h1>Koyomira</h1>
        <p>{t('auth.subtitle')}</p>
      </div>

      <div className="login-card">
        <div className="login-card-head">
          <h2>{t(mode === 'login' ? 'auth.welcomeBack' : 'cloud.registerTitle')}</h2>
          <button
            className="icon-btn"
            title={t('auth.skip')}
            aria-label={t('auth.skip')}
            onClick={onClose}
          >
            <X />
          </button>
        </div>

        <div className="segmented login-tabs">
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
          <form
            className="login-form"
            onSubmit={(event) => {
              event.preventDefault()
              void signIn()
            }}
          >
            <label className="form-field">
              <span>{t('cloud.account')}</span>
              <input
                value={account}
                placeholder={t('cloud.account')}
                autoComplete="username"
                autoFocus
                onChange={(event) => setAccount(event.target.value)}
              />
            </label>
            <label className="form-field">
              <span>{t('cloud.password')}</span>
              <input
                type="password"
                value={password}
                placeholder={t('cloud.password')}
                autoComplete="current-password"
                onChange={(event) => setPassword(event.target.value)}
              />
            </label>
            <button
              type="submit"
              className="primary login-submit"
              disabled={working || !account.trim() || !password}
            >
              <LogIn />
              {t(working ? 'cloud.signingIn' : 'cloud.signIn')}
            </button>
            <span className="form-hint">{t('cloud.signInHint')}</span>
          </form>
        ) : (
          <form
            className="login-form"
            onSubmit={(event) => {
              event.preventDefault()
              void createAccount()
            }}
          >
            <label className="form-field">
              <span>{t('cloud.username')}</span>
              <input
                value={username}
                placeholder={t('cloud.username')}
                autoComplete="username"
                maxLength={50}
                autoFocus
                onChange={(event) => setUsername(event.target.value)}
              />
            </label>
            <div className="form-field">
              <span>{t('cloud.email')}</span>
              <div className="cloud-inline">
                <input
                  type="email"
                  value={email}
                  placeholder={t('cloud.email')}
                  autoComplete="email"
                  maxLength={254}
                  onChange={(event) => setEmail(event.target.value)}
                />
                <button
                  type="button"
                  disabled={working || !email.trim()}
                  onClick={() => void sendCode()}
                >
                  {t('cloud.sendCode')}
                </button>
              </div>
            </div>
            <div className="login-split">
              <label className="form-field">
                <span>{t('cloud.password')}</span>
                <input
                  type="password"
                  value={password}
                  placeholder={t('cloud.password')}
                  autoComplete="new-password"
                  maxLength={72}
                  onChange={(event) => setPassword(event.target.value)}
                />
              </label>
              <label className="form-field">
                <span>{t('cloud.confirmPassword')}</span>
                <input
                  type="password"
                  value={confirm}
                  placeholder={t('cloud.confirmPassword')}
                  autoComplete="new-password"
                  maxLength={72}
                  onChange={(event) => setConfirm(event.target.value)}
                />
              </label>
            </div>
            <label className="form-field">
              <span>{t('cloud.code')}</span>
              <input
                value={code}
                placeholder={t('cloud.code')}
                inputMode="numeric"
                maxLength={6}
                onChange={(event) => setCode(event.target.value)}
              />
            </label>
            <button
              type="submit"
              className="primary login-submit"
              disabled={
                working || !username.trim() || !email.trim() || !password || !confirm || !code
              }
            >
              <UserPlus />
              {t(working ? 'cloud.creating' : 'cloud.createAccount')}
            </button>
            <span className="form-hint">{t('cloud.registerHint')}</span>
          </form>
        )}

        {(error || notice) && (
          <p className={error ? 'backup-error' : 'muted'} role={error ? 'alert' : 'status'}>
            {error ?? notice}
          </p>
        )}

        <div className="login-footer">
          <button type="button" onClick={onClose}>
            {t('auth.skip')}
          </button>
        </div>
      </div>
    </main>
  )
}
