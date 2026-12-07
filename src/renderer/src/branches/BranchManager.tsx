import { useEffect, useState } from 'react'
import { Ellipsis, GitBranch, GitCompare, GitMerge, Pencil, Plus, Trash2, X } from 'lucide-react'
import type { ID, ScriptBranch } from '../../../shared/types'
import { useSettings, useT } from '../stores/settings'
import { useNav } from '../stores/nav'
import { useWorkspace } from '../stores/workspace'
import { MenuButton } from '../components/Menu'
import { useTutorialOffer } from '../onboarding/useTutorialOffer'
import { BranchDialog } from './BranchDialog'
import { BranchDiff } from './BranchDiff'
import { BranchMergeDialog } from './BranchMergeDialog'

export function BranchManager({ onClose }: { onClose(): void }): React.JSX.Element | null {
  const t = useT()
  const language = useSettings((s) => s.settings.language)
  const activeProjectId = useWorkspace((s) => s.activeProjectId)
  const branches = useWorkspace((s) => s.branches)
  const activeBranchId = useWorkspace((s) => s.activeBranchId)
  const refreshBranches = useWorkspace((s) => s.refreshBranches)
  const enterBranch = useWorkspace((s) => s.enterBranch)
  const exitBranch = useWorkspace((s) => s.exitBranch)
  const updateBranch = useWorkspace((s) => s.updateBranch)
  const removeBranch = useWorkspace((s) => s.removeBranch)
  const [dialog, setDialog] = useState<'create' | ScriptBranch | null>(null)
  const [diffBranchId, setDiffBranchId] = useState<ID | null>(null)
  const [mergeBranchId, setMergeBranchId] = useState<ID | null>(null)
  useTutorialOffer('branch')

  useEffect(() => {
    void (async () => {
      if (await useWorkspace.getState().flush()) await refreshBranches()
    })()
  }, [refreshBranches, activeProjectId])

  if (!activeProjectId) return null

  const date = (value: number): string =>
    new Date(value).toLocaleString(language, {
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit'
    })

  const enter = async (id: ID): Promise<void> => {
    if (await enterBranch(id)) {
      useNav.getState().setPage('script')
      onClose()
    }
  }

  const openDiff = async (id: ID): Promise<void> => {
    if (await useWorkspace.getState().flush()) setDiffBranchId(id)
  }

  const openMerge = async (id: ID): Promise<void> => {
    if (await useWorkspace.getState().flush()) setMergeBranchId(id)
  }

  return (
    <div className="modal-backdrop" onMouseDown={onClose}>
      <div
        className="modal branch-manager"
        role="dialog"
        aria-label={t('branch.heading')}
        onMouseDown={(e) => e.stopPropagation()}
        onKeyDown={(e) => e.key === 'Escape' && onClose()}
      >
        <div className="branch-manager-head" data-tour="branch-head">
          <div>
            <h3>{t('branch.heading')}</h3>
            <p className="muted">{t('branch.headingHint')}</p>
          </div>
          <div className="row-actions">
            <button className="primary" onClick={() => setDialog('create')}>
              <Plus />
              {t('branch.new')}
            </button>
            <button className="icon-btn" onClick={onClose} aria-label={t('common.close')}>
              <X />
            </button>
          </div>
        </div>

        {branches.length === 0 && <p className="muted branch-empty">{t('branch.empty')}</p>}

        <ul className="branch-list" data-tour="branch-list">
          {branches.map((branch) => {
            const active = branch.id === activeBranchId
            return (
              <li
                key={branch.id}
                className={`branch-card ${branch.status} ${active ? 'active' : ''}`}
              >
                <div className="branch-card-top">
                  <div className="branch-card-title">
                    <GitBranch />
                    <h4>{branch.name}</h4>
                    {active && <span className="badge branch-current">{t('branch.current')}</span>}
                    <span className={`badge branch-status ${branch.status}`}>
                      {t(
                        branch.status === 'active' ? 'branch.statusActive' : 'branch.statusArchived'
                      )}
                    </span>
                  </div>
                  <span className="row-actions" data-tour="branch-actions">
                    {branch.status === 'active' &&
                      (active ? (
                        <button onClick={() => void exitBranch()}>{t('branch.exit')}</button>
                      ) : (
                        <button className="primary" onClick={() => void enter(branch.id)}>
                          {t('branch.enter')}
                        </button>
                      ))}
                    <button onClick={() => void openDiff(branch.id)}>
                      <GitCompare />
                      {t('branch.diff')}
                    </button>
                    <button
                      onClick={() => void openMerge(branch.id)}
                      disabled={branch.status !== 'active'}
                    >
                      <GitMerge />
                      {t('branch.merge')}
                    </button>
                    <MenuButton
                      className="icon-btn"
                      title={t('branch.more')}
                      align="end"
                      items={[
                        {
                          key: 'rename',
                          label: t('branch.rename'),
                          icon: <Pencil />,
                          onSelect: () => setDialog(branch)
                        },
                        {
                          key: 'archive',
                          label: t(
                            branch.status === 'active' ? 'branch.archive' : 'branch.unarchive'
                          ),
                          onSelect: () =>
                            updateBranch(branch.id, {
                              status: branch.status === 'active' ? 'archived' : 'active'
                            })
                        },
                        {
                          key: 'delete',
                          label: t('common.delete'),
                          icon: <Trash2 />,
                          danger: true,
                          onSelect: () => {
                            if (window.confirm(t('branch.confirmDelete', { name: branch.name }))) {
                              void removeBranch(branch.id)
                            }
                          }
                        }
                      ]}
                    >
                      <Ellipsis />
                    </MenuButton>
                  </span>
                </div>
                {branch.description && <p className="branch-description">{branch.description}</p>}
                <p className="branch-meta">
                  <span>{t('branch.scenes', { n: branch.sceneCount })}</span>
                  <span>{t('branch.changedScenes', { n: branch.changedSceneCount })}</span>
                  <span>
                    {t('branch.lineStats', {
                      added: branch.addedLines,
                      removed: branch.removedLines,
                      changed: branch.changedLines
                    })}
                  </span>
                  <span>
                    {t('branch.lastEdited', {
                      date: date(branch.lastEditedAt ?? branch.updatedAt)
                    })}
                  </span>
                </p>
              </li>
            )
          })}
        </ul>

        {dialog && (
          <BranchDialog
            mode={dialog === 'create' ? 'create' : 'rename'}
            branch={dialog === 'create' ? undefined : dialog}
            onClose={() => setDialog(null)}
          />
        )}
        {diffBranchId && (
          <BranchDiff branchId={diffBranchId} onClose={() => setDiffBranchId(null)} />
        )}
        {mergeBranchId && (
          <BranchMergeDialog branchId={mergeBranchId} onClose={() => setMergeBranchId(null)} />
        )}
      </div>
    </div>
  )
}
