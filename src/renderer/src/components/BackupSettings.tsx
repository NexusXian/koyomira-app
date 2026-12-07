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
  BACKUP_RETENTION,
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
  const removeMany = useBackups((s) => s.removeMany)
  const restore = useBackups((s) => s.restore)
  const openFolder = useBackups((s) => s.openFolder)
  const [confirming, setConfirming] = useState<BackupInfo | null>(null)
  const [selected, setSelected] = useState<string[]>([])
  const [retention, setRetention] = useState(String(autoBackup.retentionCount))

  useEffect(() => {
    void load()
  }, [load])

  const setBackup = (patch: Partial<BackupOptions>): void => {
    void updateSettings({ autoBackup: { ...autoBackup, ...patch } })
  }

  const commitRetention = (raw: string): void => {
    const parsed = raw.trim() === '' ? NaN : Number(raw)
    const count = Number.isFinite(parsed)
      ? Math.min(BACKUP_RETENTION.max, Math.max(BACKUP_RETENTION.min, Math.round(parsed)))
      : autoBackup.retentionCount
    setRetention(String(count))
    if (count !== autoBackup.retentionCount) setBackup({ retentionCount: count })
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
  const selectedNames = selected.filter((name) => backups.some((b) => b.name === name))
  const allSelected = backups.length > 0 && selectedNames.length === backups.length

  const toggle = (name: string): void =>
    setSelected((current) =>
      current.includes(name) ? current.filter((n) => n !== name) : [...current, name]
    )

  const toggleAll = (): void => setSelected(allSelected ? [] : backups.map((b) => b.name))

  const removeSelected = (): void => {
    if (!window.confirm(t('backup.confirmDeleteSelected', { n: selectedNames.length }))) return
    const names = selectedNames
    setSelected([])
    void removeMany(names)
  }

  return (
    <section className="settings-group" data-tour="settings-backup">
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
        <input
          id="backup-retention"
          className="backup-retention-input"
          type="number"
          min={BACKUP_RETENTION.min}
          max={BACKUP_RETENTION.max}
          step={1}
          value={retention}
          aria-label={t('backup.retention')}
          onChange={(e) => setRetention(e.target.value)}
          onBlur={(e) => commitRetention(e.currentTarget.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter') e.currentTarget.blur()
          }}
        />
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
        {backups.length > 0 && (
          <div className="backup-bulk">
            <label className="backup-select-all">
              <input
                type="checkbox"
                checked={allSelected}
                aria-label={t('backup.selectAll')}
                onChange={toggleAll}
              />
              {t('backup.selectAll')}
            </label>
            <button
              className="danger"
              disabled={busy || selectedNames.length === 0}
              onClick={removeSelected}
            >
              <Trash2 />
              {t('backup.deleteSelected')}
            </button>
          </div>
        )}
        {backups.length === 0 ? (
          <p className="muted">{loading ? t('backup.loading') : t('backup.empty')}</p>
        ) : (
          <ul>
            {backups.map((backup) => (
              <li key={backup.name} className={selected.includes(backup.name) ? 'selected' : ''}>
                <input
                  type="checkbox"
                  checked={selected.includes(backup.name)}
                  aria-label={t('backup.select')}
                  onChange={() => toggle(backup.name)}
                />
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
                        setSelected((current) => current.filter((name) => name !== backup.name))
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
