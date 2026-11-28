import { useState } from 'react'
import { Camera, GitCompare, RotateCcw, Trash2 } from 'lucide-react'
import type { ID, SnapshotMeta } from '../../../shared/types'
import { useSettings, useT } from '../stores/settings'
import { useWorkspace } from '../stores/workspace'
import { PanelSection } from './PanelSection'
import { SnapshotDiff } from './SnapshotDiff'

export function SnapshotPanel(): React.JSX.Element | null {
  const t = useT()
  const language = useSettings((s) => s.settings.language)
  const activeChapterId = useWorkspace((s) => s.activeChapterId)
  const activeBranchId = useWorkspace((s) => s.activeBranchId)
  const snapshots = useWorkspace((s) => s.snapshots)
  const createSnapshot = useWorkspace((s) => s.createSnapshot)
  const restoreSnapshot = useWorkspace((s) => s.restoreSnapshot)
  const removeSnapshot = useWorkspace((s) => s.removeSnapshot)
  const [selected, setSelected] = useState<ID[]>([])
  const [pair, setPair] = useState<[SnapshotMeta, SnapshotMeta] | null>(null)

  if (!activeChapterId || activeBranchId) return null

  const compare = snapshots
    .filter((s) => selected.includes(s.id))
    .sort((a, b) => a.createdAt - b.createdAt)

  const toggle = (id: ID): void =>
    setSelected((current) => {
      if (current.includes(id)) return current.filter((x) => x !== id)
      // A third pick replaces the oldest selection.
      return [...current, id].slice(-2)
    })

  return (
    <PanelSection
      id="snapshots"
      className="snapshots"
      tour="snapshot-panel"
      title={t('snapshot.heading')}
      actions={
        <>
          <button
            className="icon-btn"
            disabled={compare.length !== 2}
            title={t('snapshot.compareHint')}
            onClick={() => compare.length === 2 && setPair([compare[0], compare[1]])}
          >
            <GitCompare />
            {t('snapshot.compare')}
          </button>
          <button className="icon-btn" onClick={() => void createSnapshot()}>
            <Camera />
            {t('snapshot.save')}
          </button>
        </>
      }
    >
      {snapshots.length === 0 && <p className="muted">{t('snapshot.empty')}</p>}
      {snapshots.length > 1 && (
        <p className="muted snapshot-select-hint">
          {selected.length === 2
            ? t('snapshot.selected', { n: selected.length })
            : t('snapshot.selectHint')}
        </p>
      )}
      <ul>
        {snapshots.map((s) => (
          <li key={s.id} className={selected.includes(s.id) ? 'selected' : ''}>
            <input
              type="checkbox"
              checked={selected.includes(s.id)}
              aria-label={t('snapshot.select')}
              onChange={() => toggle(s.id)}
            />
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
                    setSelected((current) => current.filter((id) => id !== s.id))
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
      {pair && <SnapshotDiff older={pair[0]} newer={pair[1]} onClose={() => setPair(null)} />}
    </PanelSection>
  )
}
