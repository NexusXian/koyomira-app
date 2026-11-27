import { Camera, RotateCcw, Trash2 } from 'lucide-react'
import { useSettings, useT } from '../stores/settings'
import { useWorkspace } from '../stores/workspace'
import { PanelSection } from './PanelSection'

export function SnapshotPanel(): React.JSX.Element | null {
  const t = useT()
  const language = useSettings((s) => s.settings.language)
  const activeChapterId = useWorkspace((s) => s.activeChapterId)
  const snapshots = useWorkspace((s) => s.snapshots)
  const createSnapshot = useWorkspace((s) => s.createSnapshot)
  const restoreSnapshot = useWorkspace((s) => s.restoreSnapshot)
  const removeSnapshot = useWorkspace((s) => s.removeSnapshot)

  if (!activeChapterId) return null

  return (
    <PanelSection
      id="snapshots"
      className="snapshots"
      tour="snapshot-panel"
      title={t('snapshot.heading')}
      actions={
        <button className="icon-btn" onClick={() => void createSnapshot()}>
          <Camera />
          {t('snapshot.save')}
        </button>
      }
    >
      {snapshots.length === 0 && <p className="muted">{t('snapshot.empty')}</p>}
      <ul>
        {snapshots.map((s) => (
          <li key={s.id}>
            <span className={`badge ${s.reason}`}>{t(`snapshot.${s.reason}`)}</span>
            <span>
              {new Date(s.createdAt).toLocaleString(language, {
                month: '2-digit',
                day: '2-digit',
                hour: '2-digit',
                minute: '2-digit'
              })}
            </span>
            <span className="muted">{t('common.words', { n: s.wordCount })}</span>
            <span className="snapshot-actions">
              <button
                className="restore"
                onClick={() => {
                  if (window.confirm(t('snapshot.confirmRestore'))) {
                    void restoreSnapshot(s.id)
                  }
                }}
              >
                <RotateCcw />
                {t('snapshot.restore')}
              </button>
              <button
                className="icon-btn danger"
                title={t('snapshot.delete')}
                aria-label={t('snapshot.delete')}
                onClick={() => {
                  if (window.confirm(t('snapshot.confirmDelete'))) {
                    void removeSnapshot(s.id)
                  }
                }}
              >
                <Trash2 />
              </button>
            </span>
          </li>
        ))}
      </ul>
    </PanelSection>
  )
}
