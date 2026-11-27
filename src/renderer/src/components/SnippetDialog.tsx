import { useState } from 'react'
import { createPortal } from 'react-dom'
import type { SnippetInput } from '../../../shared/types'
import { useT } from '../stores/settings'

interface Props {
  title: string
  initial?: Pick<SnippetInput, 'name' | 'category'>
  count: number
  onSave(input: Pick<SnippetInput, 'name' | 'category'>): void
  onClose(): void
}

/** Asks for a snippet's name and category. */
export function SnippetDialog({
  title,
  initial,
  count,
  onSave,
  onClose
}: Props): React.JSX.Element {
  const t = useT()
  const [name, setName] = useState(initial?.name ?? '')
  const [category, setCategory] = useState(initial?.category ?? '')
  const save = (): void => {
    const trimmed = name.trim()
    if (!trimmed) return
    onSave({ name: trimmed, category: category.trim() })
  }

  return createPortal(
    <div className="modal-backdrop" onMouseDown={onClose}>
      <div
        className="modal snippet-dialog"
        role="dialog"
        aria-label={title}
        onMouseDown={(e) => e.stopPropagation()}
        onKeyDown={(e) => {
          if (e.key === 'Escape') onClose()
          if (e.key === 'Enter' && e.target instanceof HTMLInputElement) {
            e.preventDefault()
            save()
          }
        }}
      >
        <h3 className="modal-title">{title}</h3>
        <label>
          {t('snippet.name')}
          <input autoFocus value={name} onChange={(e) => setName(e.target.value)} />
        </label>
        <label>
          {t('snippet.category')}
          <input value={category} onChange={(e) => setCategory(e.target.value)} />
        </label>
        <p className="muted">{t('snippet.lineCount', { n: count })}</p>
        <div className="modal-actions">
          <button onClick={onClose}>{t('common.cancel')}</button>
          <button className="primary" disabled={!name.trim()} onClick={save}>
            {t('common.save')}
          </button>
        </div>
      </div>
    </div>,
    document.body
  )
}
