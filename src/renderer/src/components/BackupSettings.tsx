import { useEffect, useState } from 'react'
import {
  Clock,
  Database,
  FolderOpen,
  HardDrive,
  History,
  RotateCcw,
  Save,
  ShieldAlert,
  Trash2
} from 'lucide-react'
import type { BackupInfo } from '../../../shared/api'
import {
  BACKUP_INTERVALS,
  BACKUP_RETENTIONS,
  type BackupSettings as BackupOptions
} from '../../../shared/settings'
import { useBackups } from '../stores/backups'
import { useSettings, useT } from '../stores/settings'

const KIND_KEY = {
  auto: 'backup.kind.auto',
  manual: 'backup.kind.manual',
  before_restore: 'backup.kind.before_restore'
} as const

function formatSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`
}

export function BackupSettings(): React.JSX.Element {
  const t = useT()
  const language = useSettings((s) => s.settings.language)
  const autoBackup = useSettings((s) => s.settings.autoBackup)
  const updateSettings = useSettings((s) => s.update)
  const backups = useBackups((s) => s.backups)
  const status = useBackups((s) => s.status)
  const loading = useBackups((s) => s.loading)
  const working = useBackups((s) => s.working)
  const restoring = useBackups((s) => s.restoring)
  const error = useBackups((s) => s.error)
  const load = useBackups((s) => s.load)
  const create = useBackups((s) => s.create)
  const remove = useBackups((s) => s.remove)
  const restore = useBackups((s) => s.restore)
  const openFolder = useBackups((s) => s.openFolder)
  const [confirming, setConfirming] = useState<BackupInfo | null>(null)

  useEffect(() => {
    void load()
  }, [load])

  const setBackup = (patch: Partial<BackupOptions>): void => {
    void updateSettings({ autoBackup: { ...autoBackup, ...patch } })
  }

  const time = (ms: number): string =>
    new Date(ms).toLocaleString(language, {
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit'
    })

  const busy = working || restoring !== null

  return (
    <section className="settings-group">
      <h3>{t('backup.title')}</h3>
      <div className="settings-row">
        <span className="settings-text">
          <span className="settings-label">
            <Database />
            {t('backup.auto')}
          </span>
          <span className="settings-hint">{t('backup.autoHint')}</span>
        </span>
        <label className="switch">
          <input
            type="checkbox"
            checked={autoBackup.enabled}
            aria-label={t('backup.auto')}
            onChange={(e) => setBackup({ enabled: e.target.checked })}
          />
          <span className="switch-track" aria-hidden="true" />
        </label>
      </div>

      <div className="settings-row">
        <label className="settings-label" htmlFor="backup-interval">
          <Clock />
          {t('backup.interval')}
        </label>
        <select
          id="backup-interval"
          value={autoBackup.intervalMinutes}
          disabled={!autoBackup.enabled}
          onChange={(e) => setBackup({ intervalMinutes: Number(e.target.value) })}
        >
          {BACKUP_INTERVALS.map((minutes) => (
            <option key={minutes} value={minutes}>
              {t('backup.minutes', { n: minutes })}
            </option>
          ))}
        </select>
      </div>

      <div className="settings-row">
        <span className="settings-text">
          <label className="settings-label" htmlFor="backup-retention">
            <History />
            {t('backup.retention')}
          </label>
          <span className="settings-hint">{t('backup.retentionHint')}</span>
        </span>
        <select
          id="backup-retention"
          value={autoBackup.retentionCount}
          onChange={(e) => setBackup({ retentionCount: Number(e.target.value) })}
        >
          {BACKUP_RETENTIONS.map((count) => (
            <option key={count} value={count}>
              {t('backup.count', { n: count })}
            </option>
          ))}
        </select>
      </div>

      <div className="settings-row">
        <span className="settings-text">
          <span className="settings-label">
            <HardDrive />
            {t('backup.overview')}
          </span>
          <span className="settings-hint">
            {t('backup.summary', { n: status.total, size: formatSize(status.totalSize) })}
          </span>
          <span className="settings-hint">
            {status.lastBackupAt
              ? t('backup.lastBackup', { time: time(status.lastBackupAt) })
              : t('backup.never')}
          </span>
        </span>
        <div className="backup-actions">
          <button disabled={busy} onClick={() => void create()}>
            <Save />
            {t('backup.create')}
          </button>
          <button onClick={() => void openFolder()}>
            <FolderOpen />
            {t('backup.openFolder')}
          </button>
        </div>
      </div>

      <div className="backup-history">
        <div className="backup-history-head">
          <span>{t('backup.history')}</span>
          <span>{t('backup.count', { n: backups.length })}</span>
        </div>
        {backups.length === 0 ? (
          <p className="muted">{loading ? t('backup.loading') : t('backup.empty')}</p>
        ) : (
          <ul>
            {backups.map((backup) => (
              <li key={backup.name}>
                <span className={`badge ${backup.kind}`}>{t(KIND_KEY[backup.kind])}</span>
                <span className="backup-time">{time(backup.createdAt)}</span>
                <span className="backup-size">{formatSize(backup.size)}</span>
                <span className="backup-actions">
                  <button className="restore" disabled={busy} onClick={() => setConfirming(backup)}>
                    <RotateCcw />
                    {t('backup.restore')}
                  </button>
                  <button
                    className="icon-btn danger"
                    disabled={busy}
                    title={t('backup.delete')}
                    aria-label={t('backup.delete')}
                    onClick={() => {
                      if (window.confirm(t('backup.confirmDelete', { name: backup.name }))) {
                        void remove(backup.name)
                      }
                    }}
                  >
                    <Trash2 />
                  </button>
                </span>
              </li>
            ))}
          </ul>
        )}
      </div>

      {error && (
        <p className="backup-error" role="alert">
          {error}
        </p>
      )}
      {restoring && (
        <p className="backup-restoring" role="status">
          {t('backup.restoring')}
        </p>
      )}

      {confirming && (
        <div className="modal-backdrop" onMouseDown={() => setConfirming(null)}>
          <div
            className="modal backup-confirm"
            role="dialog"
            aria-modal="true"
            aria-labelledby="backup-confirm-title"
            onMouseDown={(e) => e.stopPropagation()}
          >
            <h2 id="backup-confirm-title">
              <ShieldAlert />
              {t('backup.confirmTitle')}
            </h2>
            <p>{t('backup.confirmRestore', { time: time(confirming.createdAt) })}</p>
            <p className="settings-hint backup-confirm-hint">{t('backup.confirmRestoreHint')}</p>
            <div className="row-actions modal-actions">
              <button onClick={() => setConfirming(null)}>{t('common.cancel')}</button>
              <button
                className="primary"
                onClick={() => {
                  const name = confirming.name
                  setConfirming(null)
                  void restore(name)
                }}
              >
                {t('backup.confirmRestoreAction')}
              </button>
            </div>
          </div>
        </div>
      )}
    </section>
  )
}
