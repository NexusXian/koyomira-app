import { useState } from 'react'
import { createPortal } from 'react-dom'
import type { ScriptBranch } from '../../../shared/types'
import { useT } from '../stores/settings'
import { useWorkspace } from '../stores/workspace'

interface Props {
  mode: 'create' | 'rename'
  branch?: ScriptBranch
  onClose(): void
}

export function BranchDialog({ mode, branch, onClose }: Props): React.JSX.Element {
  const t = useT()
  const createBranch = useWorkspace((s) => s.createBranch)
  const updateBranch = useWorkspace((s) => s.updateBranch)
  const [name, setName] = useState(branch?.name ?? '')
  const [description, setDescription] = useState(branch?.description ?? '')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const submit = async (): Promise<void> => {
    if (!name.trim() || busy) return
    setBusy(true)
    setError(null)
    const result =
      mode === 'create'
        ? await createBranch(name.trim(), description.trim())
        : branch
          ? await updateBranch(branch.id, { name: name.trim(), description: description.trim() })
          : null
    setBusy(false)
    if (result) onClose()
    else setError(t('branch.saveFailed'))
  }

  return createPortal(
    <div className="modal-backdrop" onMouseDown={onClose}>
      <form
        className="modal branch-dialog"
        role="dialog"
        aria-label={t(mode === 'create' ? 'branch.new' : 'branch.rename')}
        onMouseDown={(e) => e.stopPropagation()}
        onSubmit={(e) => {
          e.preventDefault()
          void submit()
        }}
        onKeyDown={(e) => e.key === 'Escape' && onClose()}
      >
        <h3 className="modal-title">{t(mode === 'create' ? 'branch.new' : 'branch.rename')}</h3>
        <label>
          {t('branch.name')}
          <input
            autoFocus
            maxLength={200}
            value={name}
            placeholder={t('branch.namePlaceholder')}
            onChange={(e) => setName(e.target.value)}
          />
        </label>
        <label>
          {t('branch.description')}
          <textarea
            rows={3}
            maxLength={5000}
            value={description}
            placeholder={t('branch.descriptionPlaceholder')}
            onChange={(e) => setDescription(e.target.value)}
          />
        </label>
        {error && <p className="field-error">{error}</p>}
        <div className="row-actions modal-actions">
          <button type="button" onClick={onClose}>
            {t('common.cancel')}
          </button>
          <button type="submit" className="primary" disabled={!name.trim() || busy}>
            {t(mode === 'create' ? 'branch.create' : 'branch.saveChanges')}
          </button>
        </div>
      </form>
    </div>,
    document.body
  )
}
