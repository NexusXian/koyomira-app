import { useEffect, useMemo, useState } from 'react'
import { createPortal } from 'react-dom'
import { X } from 'lucide-react'
import type { BranchDiffSummary } from '../../../shared/diff'
import { type LineDiff } from '../../../shared/diff'
import type { ID } from '../../../shared/types'
import type { MessageKey } from '../../../shared/messages'
import { useT } from '../stores/settings'
import { useWorkspace } from '../stores/workspace'
import { describeLine } from './lineText'

const KIND_KEY: Record<LineDiff['kind'], MessageKey> = {
  same: 'snapshot.diffSame',
  added: 'snapshot.diffAdded',
  removed: 'snapshot.diffRemoved',
  changed: 'snapshot.diffChanged'
}

export function BranchDiff({
  branchId,
  onClose
}: {
  branchId: ID
  onClose(): void
}): React.JSX.Element {
  const t = useT()
  const characters = useWorkspace((s) => s.characters)
  const chapters = useWorkspace((s) => s.chapters)
  const variables = useWorkspace((s) => s.variables)
  const branch = useWorkspace((s) => s.branches.find((b) => b.id === branchId))
  const [summary, setSummary] = useState<BranchDiffSummary | null>(null)
  const [selected, setSelected] = useState<ID | null>(null)
  const [loaded, setLoaded] = useState<{ chapterId: ID; rows: LineDiff[] } | null>(null)
  const [showSame, setShowSame] = useState(false)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    let live = true
    window.api.branches
      .diffAgainstMain(branchId)
      .then((next) => {
        if (!live) return
        setSummary(next)
        const first = next.scenes.find((scene) => scene.changed) ?? next.scenes[0]
        setSelected(first?.chapterId ?? null)
      })
      .catch((err: unknown) => {
        if (live) setError(err instanceof Error ? err.message : String(err))
      })
    return () => {
      live = false
    }
  }, [branchId])

  useEffect(() => {
    if (!selected) return
    const chapterId = selected
    let live = true
    window.api.branches
      .diffSceneAgainstMain(branchId, chapterId)
      .then((next) => {
        if (live) setLoaded({ chapterId, rows: next })
      })
      .catch((err: unknown) => {
        if (live) setError(err instanceof Error ? err.message : String(err))
      })
    return () => {
      live = false
    }
  }, [branchId, selected])

  const speakers = useMemo(() => new Map(characters.map((c) => [c.id, c.name])), [characters])
  const titles = useMemo(() => new Map(chapters.map((c) => [c.id, c.title])), [chapters])
  const byId = useMemo(() => new Map(variables.map((v) => [v.id, v])), [variables])
  const scene = summary?.scenes.find((s) => s.chapterId === selected)
  const rows = loaded?.chapterId === selected ? loaded.rows : null
  const visible = useMemo(
    () => (rows ? (showSame ? rows : rows.filter((row) => row.kind !== 'same')) : []),
    [rows, showSame]
  )

  return createPortal(
    <div className="modal-backdrop" onMouseDown={onClose}>
      <div
        className="modal branch-diff-modal"
        role="dialog"
        aria-label={t('branch.diffTitle')}
        onMouseDown={(e) => e.stopPropagation()}
        onKeyDown={(e) => e.key === 'Escape' && onClose()}
      >
        <div className="snapshot-diff-head">
          <div>
            <h3>{t('branch.diffTitle')}</h3>
            <p className="muted">
              {branch?.name ?? ''} · {t('branch.diffSubtitle')}
            </p>
          </div>
          <button className="icon-btn" onClick={onClose} aria-label={t('common.close')}>
            <X />
          </button>
        </div>
        {error && <p className="field-error">{error}</p>}
        {!summary && !error && <p className="muted">{t('branch.diffLoading')}</p>}
        {summary && summary.changedSceneCount === 0 && (
          <p className="muted">{t('branch.diffEmpty')}</p>
        )}
        {summary && summary.changedSceneCount > 0 && (
          <div className="branch-diff-body">
            <ul className="branch-scene-list">
              {summary.scenes.map((item) => (
                <li key={item.chapterId}>
                  <button
                    className={`branch-scene-item ${item.changed ? 'changed' : ''} ${
                      item.chapterId === selected ? 'selected' : ''
                    }`}
                    onClick={() => setSelected(item.chapterId)}
                  >
                    <span className="branch-scene-title">{item.title}</span>
                    <span className="branch-scene-stats">
                      {item.changed
                        ? t('branch.lineStats', {
                            added: item.stats.added,
                            removed: item.stats.removed,
                            changed: item.stats.changed
                          })
                        : t('branch.noChanges')}
                    </span>
                  </button>
                </li>
              ))}
            </ul>
            <div className="branch-diff-lines">
              {scene && (
                <div className="branch-diff-scene-head">
                  <strong>{scene.title}</strong>
                  {scene.changed && (
                    <span className="muted">
                      {t('branch.lineStats', {
                        added: scene.stats.added,
                        removed: scene.stats.removed,
                        changed: scene.stats.changed
                      })}
                    </span>
                  )}
                  <label className="branch-show-same">
                    <input
                      type="checkbox"
                      checked={showSame}
                      onChange={(e) => setShowSame(e.target.checked)}
                    />
                    {t('branch.showSame')}
                  </label>
                </div>
              )}
              {!rows && <p className="muted">{t('branch.diffLoading')}</p>}
              {rows && visible.length === 0 && (
                <p className="muted">
                  {t(scene?.changed ? 'branch.diffSceneEmpty' : 'branch.noChanges')}
                </p>
              )}
              {visible.length > 0 && (
                <ol className="diff-list branch-diff-list">
                  {visible.map((row, index) => {
                    const shown = row.after ?? row.before
                    if (!shown) return null
                    const info = describeLine(shown, t, speakers, titles, byId)
                    const beforeInfo =
                      row.kind === 'changed' && row.before
                        ? describeLine(row.before, t, speakers, titles, byId)
                        : null
                    return (
                      <li
                        key={`${row.kind}:${row.after?.id ?? row.before?.id ?? index}`}
                        className={`diff-row ${row.kind}`}
                      >
                        <span className="diff-kind">{t(KIND_KEY[row.kind])}</span>
                        <div className="diff-body">
                          <span className="diff-meta">
                            {beforeInfo && beforeInfo.kind !== info.kind
                              ? `${beforeInfo.kind} → ${info.kind}`
                              : info.kind}
                          </span>
                          {row.kind === 'changed' ? (
                            <>
                              <span className="diff-before">{beforeInfo?.text}</span>
                              <span className="diff-after">{info.text}</span>
                            </>
                          ) : (
                            <span className={row.kind === 'removed' ? 'diff-before' : 'diff-after'}>
                              {info.text}
                            </span>
                          )}
                        </div>
                      </li>
                    )
                  })}
                </ol>
              )}
            </div>
          </div>
        )}
        <div className="row-actions modal-actions">
          <button onClick={onClose}>{t('common.close')}</button>
        </div>
      </div>
    </div>,
    document.body
  )
}
