import { useState } from 'react'
import { GitBranch, GitCompare, GitMerge, LogOut } from 'lucide-react'
import { useT } from '../stores/settings'
import { useWorkspace } from '../stores/workspace'
import { BranchDiff } from './BranchDiff'
import { BranchMergeDialog } from './BranchMergeDialog'

/** Editing banner shown above the scene tabs while a branch is active. */
export function BranchBar(): React.JSX.Element | null {
  const t = useT()
  const activeBranchId = useWorkspace((s) => s.activeBranchId)
  const branch = useWorkspace((s) => s.branches.find((b) => b.id === s.activeBranchId))
  const diff = useWorkspace((s) => s.branchDiff)
  const exitBranch = useWorkspace((s) => s.exitBranch)
  const [diffOpen, setDiffOpen] = useState(false)
  const [mergeOpen, setMergeOpen] = useState(false)

  if (!activeBranchId || !branch) return null

  const openDiff = async (): Promise<void> => {
    if (await useWorkspace.getState().flush()) setDiffOpen(true)
  }
  const openMerge = async (): Promise<void> => {
    if (await useWorkspace.getState().flush()) setMergeOpen(true)
  }

  const added = diff?.totals.added ?? branch.addedLines
  const removed = diff?.totals.removed ?? branch.removedLines
  const changed = diff?.totals.changed ?? branch.changedLines
  const scenes = diff?.changedSceneCount ?? branch.changedSceneCount

  return (
    <>
      <div className="branch-bar">
        <span className="branch-bar-label">
          <GitBranch />
          {t('branch.badge')}
        </span>
        <strong>{branch.name}</strong>
        <span className="muted branch-bar-notice">{t('branch.notice')}</span>
        <span className="branch-bar-stats">
          <span>{t('branch.changedScenes', { n: scenes })}</span>
          <span>{t('branch.lineStats', { added, removed, changed })}</span>
        </span>
        <span className="row-actions branch-bar-actions">
          <button onClick={() => void openDiff()}>
            <GitCompare />
            {t('branch.diff')}
          </button>
          <button onClick={() => void openMerge()}>
            <GitMerge />
            {t('branch.merge')}
          </button>
          <button onClick={() => void exitBranch()}>
            <LogOut />
            {t('branch.exit')}
          </button>
        </span>
      </div>
      {diffOpen && <BranchDiff branchId={branch.id} onClose={() => setDiffOpen(false)} />}
      {mergeOpen && <BranchMergeDialog branchId={branch.id} onClose={() => setMergeOpen(false)} />}
    </>
  )
}
