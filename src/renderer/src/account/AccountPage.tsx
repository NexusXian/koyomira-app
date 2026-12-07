import { BookOpen, LogIn, LogOut, RefreshCw, UserRound, X } from 'lucide-react'
import { useEffect, useState } from 'react'
import { cloudName, useCloud } from '../stores/cloud'
import { useNav } from '../stores/nav'
import { useSettings, useT } from '../stores/settings'
import { useTeam } from '../stores/team'
import { useWorkspace } from '../stores/workspace'
import { CloudAvatar } from '../components/CloudAvatar'
import { CloudProfile } from '../components/CloudProfile'
import { useTutorialOffer } from '../onboarding/useTutorialOffer'
import { RoleBadge } from '../team/RoleBadge'
import { TeamAvatar } from '../team/TeamAvatar'

/** The signed-in user's home: profile, personal space, teams and account actions. */
export function AccountPage({
  onClose,
  onLogin
}: {
  onClose(): void
  onLogin(): void
}): React.JSX.Element {
  const t = useT()
  const language = useSettings((s) => s.settings.language)
  const status = useCloud((s) => s.status)
  const busy = useCloud((s) => s.busy)
  const storeError = useCloud((s) => s.error)
  const load = useCloud((s) => s.load)
  const logout = useCloud((s) => s.logout)
  const sync = useCloud((s) => s.sync)
  const workspaces = useTeam((s) => s.workspaces)
  const setScope = useTeam((s) => s.setScope)
  const local = useTeam((s) => s.local)
  const projects = useWorkspace((s) => s.projects)
  const [notice, setNotice] = useState<string | null>(null)
  const user = status.user
  const working = busy || status.syncing
  useTutorialOffer('cloud', Boolean(user))

  useEffect(() => {
    void load()
    return window.api.cloud.onEvent((next) => useCloud.getState().setStatus(next))
  }, [load])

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
    setNotice(
      result.ok
        ? t('cloud.syncDone', { pushed: result.pushed, pulled: result.pulled })
        : (result.error ?? t('cloud.error'))
    )
  }

  const signOut = async (): Promise<void> => {
    setNotice(null)
    await logout()
  }

  const enterPersonal = (): void => {
    setScope(null)
    onClose()
  }

  const teamIds = new Set(local.map((item) => item.projectId))
  const personalCount = projects.filter((project) => !teamIds.has(project.id)).length
  const error = storeError ?? status.error

  return (
    <main className="editor account-page" data-tour="account-page">
      <div className="editor-head">
        <h2>{t('account.title')}</h2>
        <button className="ghost" onClick={onClose}>
          <X />
          {t('common.close')}
        </button>
      </div>

      {user ? (
        <>
          <div className="account-hero">
            <CloudAvatar name={cloudName(user)} avatar={user.avatar} />
            <span className="account-hero-text">
              <span className="account-hero-name">{cloudName(user)}</span>
              <span className="account-hero-meta">
                @{user.username} · {user.email}
              </span>
            </span>
          </div>

          <section className="settings-group">
            <h3>{t('account.profile')}</h3>
            <CloudProfile
              key={user.id}
              user={user}
              disabled={working}
              onSaved={() => setNotice(t('cloud.profileSaved'))}
            />
          </section>

          <section className="settings-group" data-tour="account-workspaces">
            <h3>{t('account.workspaces')}</h3>
            <div className="settings-row">
              <span className="settings-text">
                <span className="settings-label">
                  <BookOpen />
                  {t('team.personal')}
                </span>
                <span className="settings-hint">
                  {t('team.personalDesc')} · {t('account.projects', { n: personalCount })}
                </span>
              </span>
              <button onClick={enterPersonal}>{t('account.enter')}</button>
            </div>
          </section>

          <section className="settings-group" data-tour="account-teams">
            <h3>{t('account.teams')}</h3>
            {workspaces.length === 0 && <p className="muted">{t('account.teamsEmpty')}</p>}
            {workspaces.map((team) => (
              <button
                key={team.id}
                className="settings-row account-team"
                onClick={() => {
                  setScope(team.id)
                  useNav.getState().setPage('team')
                }}
              >
                <TeamAvatar name={team.name} avatar={team.avatar} />
                <span className="settings-text">
                  <span className="settings-label">{team.name}</span>
                  <span className="settings-hint">
                    {t('team.memberCount', { n: team.memberCount })} ·{' '}
                    {t('team.projectCount', { n: team.projectCount })}
                  </span>
                </span>
                <RoleBadge role={team.role} />
              </button>
            ))}
          </section>

          <section className="settings-group" data-tour="account-sync">
            <h3>{t('account.account')}</h3>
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
              </span>
              <button className="primary" disabled={working} onClick={() => void runSync()}>
                <RefreshCw className={working ? 'spin' : undefined} />
                {t(working ? 'cloud.syncing' : 'cloud.sync')}
              </button>
            </div>
            <div className="settings-row">
              <span className="settings-text">
                <span className="settings-label">
                  <LogOut />
                  {t('cloud.signOut')}
                </span>
                <span className="settings-hint">{t('account.signOutHint')}</span>
              </span>
              <button className="ghost danger" disabled={working} onClick={() => void signOut()}>
                <LogOut />
                {t('cloud.signOut')}
              </button>
            </div>
          </section>

          {(error || notice) && (
            <p className={error ? 'backup-error' : 'muted'} role={error ? 'alert' : 'status'}>
              {error ?? notice}
            </p>
          )}
        </>
      ) : (
        <div className="account-guest">
          <span className="account-guest-icon">
            <UserRound />
          </span>
          <h3>{t('account.guestTitle')}</h3>
          <p className="muted">{t('account.guestText')}</p>
          <button className="primary" onClick={onLogin}>
            <LogIn />
            {t('account.signIn')}
          </button>
        </div>
      )}
    </main>
  )
}
