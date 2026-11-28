import { useEffect, useMemo, useState } from 'react'
import { createPortal } from 'react-dom'
import { GitMerge, X } from 'lucide-react'
import type {
  BranchMergeDetail,
  BranchMergePreview,
  BranchMergePreviewScene,
  MergeSceneState
} from '../../../shared/diff'
import type { BranchMergeResult, ID } from '../../../shared/types'
import type { MessageKey } from '../../../shared/messages'
import { useT } from '../stores/settings'
import { useWorkspace } from '../stores/workspace'
import { BranchConflictResolver } from './BranchConflictResolver'

const STATE_KEY: Record<MergeSceneState, MessageKey> = {
  merge: 'branch.stateMerge',
  conflict: 'branch.stateConflict',
  'keep-main': 'branch.stateKeepMain',
  unchanged: 'branch.stateUnchanged'
}

export function BranchMergeDialog({
  branchId,
  onClose
}: {
  branchId: ID
  onClose(): void
}): React.JSX.Element {
  const t = useT()
  const branch = useWorkspace((s) => s.branches.find((b) => b.id === branchId))
  const [preview, setPreview] = useState<BranchMergePreview | null>(null)
  const [selected, setSelected] = useState<Set<ID>>(new Set())
  const [resolutions, setResolutions] = useState<Record<ID, 'main' | 'branch'>>({})
  const [details, setDetails] = useState<Record<ID, BranchMergeDetail>>({})
  const [expanded, setExpanded] = useState<ID | null>(null)
  const [result, setResult] = useState<BranchMergeResult | null>(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    let live = true
    window.api.branches
      .mergePreview(branchId)
      .then((next) => {
        if (!live) return
        setPreview(next)
        setSelected(new Set(next.scenes.filter((s) => s.branchChanged).map((s) => s.chapterId)))
      })
      .catch((err: unknown) => {
        if (live) setError(err instanceof Error ? err.message : String(err))
      })
    return () => {
      live = false
    }
  }, [branchId])

  const changed = useMemo(
    () => (preview ? preview.scenes.filter((scene) => scene.branchChanged) : []),
    [preview]
  )
  const unresolved = useMemo(
    () =>
      changed.filter(
        (scene) =>
          scene.state === 'conflict' &&
          selected.has(scene.chapterId) &&
          !resolutions[scene.chapterId]
      ),
    [changed, selected, resolutions]
  )

  const toggle = (id: ID): void =>
    setSelected((current) => {
      const next = new Set(current)
      if (next.has(id)) next.delete(id)
      else next.add(id)
      return next
    })

  const resolve = (id: ID, decision: 'main' | 'branch'): void =>
    setResolutions((current) => ({ ...current, [id]: decision }))

  const compare = async (id: ID): Promise<void> => {
    if (expanded === id) {
      setExpanded(null)
      return
    }
    if (!details[id]) {
      try {
        const detail = await window.api.branches.mergeDetail(branchId, id)
        setDetails((current) => ({ ...current, [id]: detail }))
      } catch (err) {
        setError(err instanceof Error ? err.message : String(err))
        return
      }
    }
    setExpanded(id)
  }

  const merge = async (): Promise<void> => {
    if (!selected.size || unresolved.length || busy) return
    if (!window.confirm(t('branch.mergeConfirm'))) return
    const ws = useWorkspace.getState()
    if (!(await ws.flush())) return
    setBusy(true)
    setError(null)
    try {
      const merged = await window.api.branches.merge(branchId, [...selected], resolutions)
      setResult(merged)
      await useWorkspace.getState().refreshBranches()
      await useWorkspace.getState().refreshBranchDiff()
      await useWorkspace.getState().refreshChapters()
      const after = useWorkspace.getState()
      if (
        !after.activeBranchId &&
        after.activeChapterId &&
        merged.mergedSceneIds.includes(after.activeChapterId)
      ) {
        await after.reloadActiveLines()
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err))
    } finally {
      setBusy(false)
    }
  }

  const sceneRow = (scene: BranchMergePreviewScene): React.JSX.Element => {
    const picked = selected.has(scene.chapterId)
    const detail = details[scene.chapterId]
    return (
      <li key={scene.chapterId} className={`branch-merge-scene ${scene.state}`}>
        <div className="branch-merge-scene-main">
          <input
            type="checkbox"
            checked={picked}
            aria-label={t('branch.selectScene', { name: scene.title })}
            onChange={() => toggle(scene.chapterId)}
          />
          <span className="branch-merge-title">{scene.title}</span>
          <span className={`badge merge-state ${scene.state}`}>{t(STATE_KEY[scene.state])}</span>
          <span className="muted">
            {t('branch.lineStats', {
              added: scene.stats.added,
              removed: scene.stats.removed,
              changed: scene.stats.changed
            })}
          </span>
        </div>
        {picked && scene.state === 'conflict' && (
          <div className="conflict-actions">
            <button
              className={resolutions[scene.chapterId] === 'main' ? 'primary' : ''}
              onClick={() => resolve(scene.chapterId, 'main')}
            >
              {t('branch.chooseMain')}
            </button>
            <button
              className={resolutions[scene.chapterId] === 'branch' ? 'primary' : ''}
              onClick={() => resolve(scene.chapterId, 'branch')}
            >
              {t('branch.chooseBranch')}
            </button>
            <button onClick={() => void compare(scene.chapterId)}>
              {t(expanded === scene.chapterId ? 'branch.hideCompare' : 'branch.compare')}
            </button>
          </div>
        )}
        {picked && scene.state === 'conflict' && expanded === scene.chapterId && detail && (
          <BranchConflictResolver
            detail={detail}
            value={resolutions[scene.chapterId]}
            onChange={(decision) => resolve(scene.chapterId, decision)}
          />
        )}
      </li>
    )
  }

  return createPortal(
    <div className="modal-backdrop" onMouseDown={onClose}>
      <div
        className="modal branch-merge-modal"
        role="dialog"
        aria-label={t('branch.mergeTitle')}
        onMouseDown={(e) => e.stopPropagation()}
        onKeyDown={(e) => e.key === 'Escape' && onClose()}
      >
        <div className="snapshot-diff-head">
          <div>
            <h3>{t('branch.mergeTitle')}</h3>
            <p className="muted">
              {branch?.name ?? ''} · {t('branch.mergeHint')}
            </p>
          </div>
          <button className="icon-btn" onClick={onClose} aria-label={t('common.close')}>
            <X />
          </button>
        </div>

        {error && <p className="field-error">{error}</p>}
        {!preview && !error && <p className="muted">{t('branch.mergeLoading')}</p>}

        {result ? (
          <div className="branch-merge-result">
            <p>
              {t('branch.mergeDone', {
                merged: result.mergedSceneIds.length,
                conflicts: result.conflictedSceneIds.length,
                skipped: result.skippedSceneIds.length
              })}
            </p>
            {result.snapshotIds.length > 0 && (
              <p className="muted">
                {t('branch.mergeSnapshots', { n: result.snapshotIds.length })}
              </p>
            )}
            <div className="row-actions modal-actions">
              <button className="primary" onClick={onClose}>
                {t('common.close')}
              </button>
            </div>
          </div>
        ) : (
          <>
            {preview && changed.length === 0 && <p className="muted">{t('branch.mergeEmpty')}</p>}
            {changed.length > 0 && <ul className="branch-merge-list">{changed.map(sceneRow)}</ul>}
            <div className="branch-merge-foot">
              <span className="muted">{t('branch.mergeSelected', { n: selected.size })}</span>
              {unresolved.length > 0 && (
                <span className="field-error">
                  {t('branch.mergeUnresolved', { n: unresolved.length })}
                </span>
              )}
            </div>
            <div className="row-actions modal-actions">
              <button onClick={onClose}>{t('common.cancel')}</button>
              <button
                className="primary"
                disabled={busy || selected.size === 0 || unresolved.length > 0}
                onClick={() => void merge()}
              >
                <GitMerge />
                {t('branch.mergeRun')}
              </button>
            </div>
          </>
        )}
      </div>
    </div>,
    document.body
  )
}
