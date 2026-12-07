import { Download, Info, Radio, RefreshCw, Rocket } from 'lucide-react'
import { UPDATE_CHANNELS, type UpdateChannel, type UpdateState } from '../../../shared/updater'
import { useSettings, useT, type TFunction } from '../stores/settings'
import { useUpdater } from '../stores/updater'

const CHANNEL_KEY = {
  stable: 'update.channel.stable',
  beta: 'update.channel.beta'
} as const

const ERROR_KEY = {
  unsupported: 'update.unsupported',
  'check-failed': 'update.checkFailed',
  'download-failed': 'update.downloadFailed',
  'save-failed': 'update.saveFailed',
  'install-failed': 'update.installFailed'
} as const

function formatSize(bytes: number): string {
  const units = ['B', 'KB', 'MB', 'GB']
  let value = bytes
  let unit = 0
  while (value >= 1024 && unit < units.length - 1) {
    value /= 1024
    unit++
  }
  return `${unit === 0 ? value : value.toFixed(1)} ${units[unit]}`
}

function statusText(state: UpdateState, t: TFunction): string {
  switch (state.status) {
    case 'checking':
      return t('update.checking')
    case 'available':
      return t('update.available', { version: state.latestVersion ?? '' })
    case 'not-available':
      return t('update.notAvailable')
    case 'downloading':
      return t('update.downloading')
    case 'downloaded':
      return t('update.downloaded')
    case 'waiting-for-save':
      return t('update.saving')
    case 'installing':
      return t('update.installing')
    case 'error':
      return state.error ? t(ERROR_KEY[state.error]) : t('update.autoCheckHint')
    default:
      return t('update.autoCheckHint')
  }
}

export function UpdateSettings(): React.JSX.Element {
  const t = useT()
  const channel = useSettings((s) => s.settings.updateChannel)
  const updateSettings = useSettings((s) => s.update)
  const state = useUpdater((s) => s.state)
  const loaded = useUpdater((s) => s.loaded)
  const check = useUpdater((s) => s.check)
  const download = useUpdater((s) => s.download)
  const install = useUpdater((s) => s.install)

  const { status, progress, error } = state
  const working =
    status === 'checking' ||
    status === 'downloading' ||
    status === 'waiting-for-save' ||
    status === 'installing'

  const retry = (): void => {
    if (error === 'download-failed') void download()
    else if (error === 'save-failed' || error === 'install-failed') void install()
    else void check()
  }

  let action: React.JSX.Element
  if (status === 'available') {
    action = (
      <button className="primary" onClick={() => void download()}>
        <Download />
        {t('update.download')}
      </button>
    )
  } else if (status === 'downloaded' || status === 'waiting-for-save' || status === 'installing') {
    action = (
      <button className="primary" disabled={status !== 'downloaded'} onClick={() => void install()}>
        <Rocket />
        {t('update.install')}
      </button>
    )
  } else if (status === 'error') {
    action = (
      <button onClick={retry}>
        <RefreshCw />
        {t('update.retry')}
      </button>
    )
  } else {
    action = (
      <button className="primary" disabled={working} onClick={() => void check()}>
        <RefreshCw className={status === 'checking' ? 'spin' : undefined} />
        {t(status === 'not-available' ? 'update.recheck' : 'update.check')}
      </button>
    )
  }

  return (
    <section className="settings-group" data-tour="settings-update">
      <h3>{t('update.title')}</h3>

      {loaded && (
        <div className="settings-row">
          <span className="settings-label">
            <Info />
            {t('update.version')}
          </span>
          <span>{state.currentVersion}</span>
        </div>
      )}

      <div className="settings-row">
        <label className="settings-label" htmlFor="update-channel">
          <Radio />
          {t('update.channel')}
        </label>
        <select
          id="update-channel"
          value={channel}
          disabled={working}
          onChange={(e) => void updateSettings({ updateChannel: e.target.value as UpdateChannel })}
        >
          {UPDATE_CHANNELS.map((option) => (
            <option key={option} value={option}>
              {t(CHANNEL_KEY[option])}
            </option>
          ))}
        </select>
      </div>

      <div className="settings-row">
        <span className="settings-text">
          <span className="settings-label">
            <RefreshCw />
            {t('update.software')}
          </span>
          <span className="settings-hint" role="status">
            {statusText(state, t)}
          </span>
          {state.forceUpdate && state.latestVersion && (
            <span className="settings-hint update-required">{t('update.required')}</span>
          )}
          {progress && (
            <span className="update-progress">
              <span
                className="update-progress-bar"
                role="progressbar"
                aria-valuemin={0}
                aria-valuemax={100}
                aria-valuenow={Math.round(progress.percent)}
              >
                <span style={{ width: `${Math.min(100, progress.percent)}%` }} />
              </span>
              <span className="settings-hint">
                {progress.total > 0
                  ? t('update.progress', {
                      percent: Math.round(progress.percent),
                      transferred: formatSize(progress.transferred),
                      total: formatSize(progress.total),
                      speed: formatSize(progress.bytesPerSecond)
                    })
                  : `${Math.round(progress.percent)}%`}
              </span>
            </span>
          )}
        </span>
        {loaded && <div className="row-actions">{action}</div>}
      </div>

      {state.releaseNotes && state.latestVersion && (
        <div className="update-notes">
          <span className="settings-label">{t('update.releaseNotes')}</span>
          <p>{state.releaseNotes}</p>
        </div>
      )}
    </section>
  )
}
