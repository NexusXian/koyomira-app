import { useState } from 'react'
import { createPortal } from 'react-dom'
import { Check, Hash, Pencil, Plus, ToggleLeft, Trash2, X } from 'lucide-react'
import type { Variable, VariableInput, VariableType } from '../../../shared/types'
import { useT } from '../stores/settings'
import { useWorkspace } from '../stores/workspace'
import { defaultValueFor } from '../utils/branching'
import { NumberField } from './NumberField'
import { PanelSection } from './PanelSection'

type Editing = { mode: 'new' } | { mode: 'edit'; variable: Variable } | null

const TYPE_ICON = { bool: ToggleLeft, number: Hash }

export function VariablePanel(): React.JSX.Element {
  const t = useT()
  const variables = useWorkspace((s) => s.variables)
  const removeVariable = useWorkspace((s) => s.removeVariable)
  const [editing, setEditing] = useState<Editing>(null)

  return (
    <PanelSection
      id="variables"
      tour="variable-panel"
      title={t('variable.heading', { n: variables.length })}
      actions={
        <button
          className="icon-btn"
          title={t('variable.new')}
          aria-label={t('variable.new')}
          onClick={() => setEditing({ mode: 'new' })}
        >
          <Plus />
        </button>
      }
    >
      {variables.length === 0 && <p className="muted">{t('variable.empty')}</p>}
      <ul className="variable-list">
        {variables.map((v) => {
          const Icon = TYPE_ICON[v.type]
          return (
            <li key={v.id} className="variable-item" title={v.description}>
              <Icon className="variable-type" />
              <span className="variable-name">{v.name}</span>
              <span className="variable-default">
                {typeof v.defaultValue === 'boolean'
                  ? t(v.defaultValue ? 'variable.true' : 'variable.false')
                  : v.defaultValue}
              </span>
              <span className="row-actions">
                <button
                  className="icon-btn"
                  title={t('common.edit')}
                  aria-label={t('common.edit')}
                  onClick={() => setEditing({ mode: 'edit', variable: v })}
                >
                  <Pencil />
                </button>
                <button
                  className="icon-btn danger"
                  title={t('common.delete')}
                  aria-label={t('common.delete')}
                  onClick={() => {
                    if (window.confirm(t('variable.confirmDelete', { name: v.name }))) {
                      void removeVariable(v.id)
                    }
                  }}
                >
                  <Trash2 />
                </button>
              </span>
            </li>
          )
        })}
      </ul>
      {editing && (
        <VariableForm
          key={editing.mode === 'edit' ? editing.variable.id : 'new'}
          initial={editing.mode === 'edit' ? editing.variable : undefined}
          onClose={() => setEditing(null)}
        />
      )}
    </PanelSection>
  )
}

function VariableForm({
  initial,
  onClose
}: {
  initial?: Variable
  onClose(): void
}): React.JSX.Element {
  const t = useT()
  const createVariable = useWorkspace((s) => s.createVariable)
  const updateVariable = useWorkspace((s) => s.updateVariable)
  const [form, setForm] = useState<VariableInput>({
    name: initial?.name ?? '',
    type: initial?.type ?? 'bool',
    defaultValue: initial?.defaultValue ?? false,
    description: initial?.description ?? ''
  })
  const [saving, setSaving] = useState(false)

  const setType = (type: VariableType): void =>
    setForm((f) => ({ ...f, type, defaultValue: type === 'bool' ? false : defaultValueFor(type) }))

  const submit = async (e: React.FormEvent): Promise<void> => {
    e.preventDefault()
    if (!form.name.trim() || saving) return
    setSaving(true)
    const input: VariableInput = {
      ...form,
      name: form.name.trim(),
      description: form.description?.trim() || undefined
    }
    const ok = initial ? await updateVariable(initial.id, input) : await createVariable(input)
    setSaving(false)
    if (ok) onClose()
  }

  return createPortal(
    <div className="modal-backdrop" onMouseDown={onClose}>
      <form
        className="modal variable-form"
        onMouseDown={(e) => e.stopPropagation()}
        onSubmit={(e) => void submit(e)}
        onKeyDown={(e) => e.key === 'Escape' && onClose()}
      >
        <label className="modal-title">{t(initial ? 'variable.edit' : 'variable.new')}</label>
        <label>
          {t('variable.name')}
          <input
            value={form.name}
            maxLength={64}
            autoFocus
            required
            spellCheck={false}
            placeholder={t('variable.namePlaceholder')}
            onChange={(e) => setForm((f) => ({ ...f, name: e.target.value }))}
          />
        </label>
        <div className="form-field">
          <span>{t('variable.type')}</span>
          <div className="segmented" role="radiogroup" aria-label={t('variable.type')}>
            {(['bool', 'number'] as const).map((type) => {
              const Icon = TYPE_ICON[type]
              return (
                <button
                  key={type}
                  type="button"
                  role="radio"
                  aria-checked={form.type === type}
                  className={form.type === type ? 'selected' : ''}
                  disabled={Boolean(initial) && initial?.type !== type}
                  onClick={() => setType(type)}
                >
                  <Icon />
                  {t(`variable.type.${type}`)}
                </button>
              )
            })}
          </div>
          {initial && <span className="form-hint">{t('variable.typeLocked')}</span>}
        </div>
        <div className="form-field">
          <span>{t('variable.default')}</span>
          {typeof form.defaultValue === 'boolean' ? (
            <div className="segmented" role="radiogroup" aria-label={t('variable.default')}>
              {[true, false].map((v) => (
                <button
                  key={String(v)}
                  type="button"
                  role="radio"
                  aria-checked={form.defaultValue === v}
                  className={form.defaultValue === v ? 'selected' : ''}
                  onClick={() => setForm((f) => ({ ...f, defaultValue: v }))}
                >
                  {t(v ? 'variable.true' : 'variable.false')}
                </button>
              ))}
            </div>
          ) : (
            <NumberField
              value={form.defaultValue}
              aria-label={t('variable.default')}
              onChange={(defaultValue) => setForm((f) => ({ ...f, defaultValue }))}
            />
          )}
        </div>
        <label>
          {t('variable.description')}
          <input
            value={form.description}
            maxLength={2000}
            placeholder={t('variable.descriptionPlaceholder')}
            onChange={(e) => setForm((f) => ({ ...f, description: e.target.value }))}
          />
        </label>
        <div className="row-actions modal-actions">
          <button type="button" onClick={onClose}>
            <X />
            {t('common.cancel')}
          </button>
          <button type="submit" className="primary" disabled={!form.name.trim() || saving}>
            <Check />
            {t(initial ? 'common.save' : 'common.create')}
          </button>
        </div>
      </form>
    </div>,
    document.body
  )
}
