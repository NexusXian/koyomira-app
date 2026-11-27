import { Check, ImagePlus, Pencil, Pipette, Trash2, UserPlus, X } from 'lucide-react'
import { useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import type { Character, CharacterInput } from '../../../shared/types'
import { useT } from '../stores/settings'
import { useWorkspace } from '../stores/workspace'
import { fileToAvatar } from '../utils/image'
import { Avatar } from './Avatar'
import { PanelSection } from './PanelSection'

const PALETTE = [
  '#e0607e',
  '#f28aa8',
  '#c2564f',
  '#e8743b',
  '#e09a3f',
  '#d4b13a',
  '#9cb83f',
  '#4fae7c',
  '#2f9e8f',
  '#3fb3c2',
  '#4f8fe0',
  '#3f5fc2',
  '#7a6be0',
  '#9b6be0',
  '#c46bd0',
  '#a0705a',
  '#7a8597',
  '#3d4452'
]

const HEX_COLOR = /^#[0-9a-f]{6}$/i

type Editing = { mode: 'new' } | { mode: 'edit'; character: Character } | null

export function CharacterPanel(): React.JSX.Element {
  const t = useT()
  const characters = useWorkspace((s) => s.characters)
  const removeCharacter = useWorkspace((s) => s.removeCharacter)
  const [editing, setEditing] = useState<Editing>(null)

  return (
    <PanelSection
      id="characters"
      tour="character-panel"
      title={t('character.heading', { n: characters.length })}
      actions={
        <button
          className="icon-btn"
          title={t('character.new')}
          aria-label={t('character.new')}
          onClick={() => setEditing({ mode: 'new' })}
        >
          <UserPlus />
        </button>
      }
    >
      {characters.length === 0 && <p className="muted">{t('character.empty')}</p>}
      <ul className="character-list">
        {characters.map((c) => (
          <li
            key={c.id}
            className="character-card"
            style={{ '--char-color': c.color } as React.CSSProperties}
          >
            <Avatar character={c} />
            <div className="character-info">
              <div className="character-name">
                {c.name}
                {c.firstPerson && (
                  <span className="muted-inline">
                    {t('character.selfRef', { v: c.firstPerson })}
                  </span>
                )}
              </div>
              {(c.speechStyle || c.profile) && (
                <div className="character-desc">{c.speechStyle || c.profile}</div>
              )}
            </div>
            <span className="row-actions">
              <button
                className="icon-btn"
                title={t('common.edit')}
                aria-label={t('common.edit')}
                onClick={() => setEditing({ mode: 'edit', character: c })}
              >
                <Pencil />
              </button>
              <button
                className="icon-btn danger"
                title={t('common.delete')}
                aria-label={t('common.delete')}
                onClick={() => {
                  if (window.confirm(t('character.confirmDelete', { name: c.name }))) {
                    void removeCharacter(c.id)
                  }
                }}
              >
                <Trash2 />
              </button>
            </span>
          </li>
        ))}
      </ul>
      {editing && (
        <CharacterForm
          key={editing.mode === 'edit' ? editing.character.id : 'new'}
          initial={editing.mode === 'edit' ? editing.character : undefined}
          defaultColor={
            PALETTE.find((p) => !characters.some((c) => c.color.toLowerCase() === p)) ??
            PALETTE[characters.length % PALETTE.length]
          }
          onClose={() => setEditing(null)}
        />
      )}
    </PanelSection>
  )
}

interface FormProps {
  initial?: Character
  defaultColor: string
  onClose(): void
}

function CharacterForm({ initial, defaultColor, onClose }: FormProps): React.JSX.Element {
  const t = useT()
  const createCharacter = useWorkspace((s) => s.createCharacter)
  const updateCharacter = useWorkspace((s) => s.updateCharacter)
  const [form, setForm] = useState<CharacterInput>({
    name: initial?.name ?? '',
    firstPerson: initial?.firstPerson ?? '',
    speechStyle: initial?.speechStyle ?? '',
    profile: initial?.profile ?? '',
    color: initial?.color ?? defaultColor,
    avatar: initial?.avatar
  })
  const [saving, setSaving] = useState(false)
  const [imageError, setImageError] = useState(false)
  const fileRef = useRef<HTMLInputElement>(null)

  const pickImage = async (e: React.ChangeEvent<HTMLInputElement>): Promise<void> => {
    const file = e.target.files?.[0]
    e.target.value = ''
    if (!file) return
    try {
      const avatar = await fileToAvatar(file)
      setForm((f) => ({ ...f, avatar }))
      setImageError(false)
    } catch {
      setImageError(true)
    }
  }

  const field =
    (key: Exclude<keyof CharacterInput, 'avatar'>) =>
    (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>): void =>
      setForm((f) => ({ ...f, [key]: e.target.value }))

  const submit = async (e: React.FormEvent): Promise<void> => {
    e.preventDefault()
    if (!form.name.trim() || saving) return
    setSaving(true)
    const input: CharacterInput = {
      name: form.name.trim(),
      firstPerson: form.firstPerson?.trim() || undefined,
      speechStyle: form.speechStyle?.trim() || undefined,
      profile: form.profile?.trim() || undefined,
      color: form.color,
      avatar: form.avatar
    }
    const ok = initial ? await updateCharacter(initial.id, input) : await createCharacter(input)
    setSaving(false)
    if (ok) onClose()
  }

  // Portal: the glass panel's backdrop-filter would otherwise trap and clip the fixed modal.
  return createPortal(
    <div className="modal-backdrop" onMouseDown={onClose}>
      <form
        className="modal character-form"
        onMouseDown={(e) => e.stopPropagation()}
        onSubmit={(e) => void submit(e)}
        onKeyDown={(e) => e.key === 'Escape' && onClose()}
      >
        <label className="modal-title">{t(initial ? 'character.edit' : 'character.new')}</label>
        <div className="image-row">
          <Avatar
            character={{ name: form.name || '?', color: form.color, avatar: form.avatar }}
            size="large"
          />
          <div className="image-actions">
            <span>{t('character.image')}</span>
            <div className="row-actions always">
              <button type="button" className="ghost" onClick={() => fileRef.current?.click()}>
                <ImagePlus />
                {t(form.avatar ? 'character.imageReplace' : 'character.imageUpload')}
              </button>
              {form.avatar && (
                <button
                  type="button"
                  className="ghost danger"
                  onClick={() => setForm((f) => ({ ...f, avatar: undefined }))}
                >
                  <Trash2 />
                  {t('character.imageRemove')}
                </button>
              )}
            </div>
            {imageError && <span className="field-error">{t('character.imageError')}</span>}
          </div>
          <input
            ref={fileRef}
            type="file"
            accept="image/png,image/jpeg,image/webp,image/gif"
            hidden
            onChange={(e) => void pickImage(e)}
          />
        </div>
        <label>
          {t('character.name')}
          <input value={form.name} onChange={field('name')} maxLength={200} autoFocus required />
        </label>
        <label>
          {t('character.firstPerson')}
          <input
            value={form.firstPerson}
            onChange={field('firstPerson')}
            maxLength={50}
            placeholder={t('character.firstPersonPlaceholder')}
          />
        </label>
        <label>
          {t('character.speechStyle')}
          <input
            value={form.speechStyle}
            onChange={field('speechStyle')}
            maxLength={2000}
            placeholder={t('character.speechStylePlaceholder')}
          />
        </label>
        <label>
          {t('character.profile')}
          <textarea value={form.profile} onChange={field('profile')} maxLength={10000} rows={4} />
        </label>
        <div className="color-field">
          <span>{t('character.color')}</span>
          <ColorPicker value={form.color} onChange={(color) => setForm((f) => ({ ...f, color }))} />
        </div>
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

function ColorPicker({
  value,
  onChange
}: {
  value: string
  onChange(color: string): void
}): React.JSX.Element {
  const t = useT()
  const [draft, setDraft] = useState(value)
  const [lastValue, setLastValue] = useState(value)
  if (value !== lastValue) {
    setLastValue(value)
    setDraft(value)
  }
  const isCustom = !PALETTE.includes(value.toLowerCase())

  const commitDraft = (text: string): void => {
    const hex = text.startsWith('#') ? text : `#${text}`
    if (HEX_COLOR.test(hex)) onChange(hex.toLowerCase())
  }

  return (
    <div className="color-picker">
      <div className="swatch-grid" role="radiogroup" aria-label={t('character.color')}>
        {PALETTE.map((c) => (
          <button
            key={c}
            type="button"
            role="radio"
            aria-checked={value.toLowerCase() === c}
            className={`swatch ${value.toLowerCase() === c ? 'selected' : ''}`}
            style={{ '--swatch': c } as React.CSSProperties}
            title={c}
            onClick={() => onChange(c)}
          />
        ))}
        <label
          className={`swatch custom ${isCustom ? 'selected' : ''}`}
          style={isCustom ? ({ '--swatch': value } as React.CSSProperties) : undefined}
          title={t('character.customColor')}
        >
          <Pipette className="custom-icon" />
          <input
            type="color"
            value={value}
            aria-label={t('character.customColor')}
            onChange={(e) => onChange(e.target.value)}
          />
        </label>
      </div>
      <div className="hex-row">
        <span className="hex-preview" style={{ background: value }} />
        <input
          className="hex-input"
          value={draft}
          maxLength={7}
          spellCheck={false}
          aria-label={t('character.hex')}
          onChange={(e) => {
            setDraft(e.target.value)
            commitDraft(e.target.value.trim())
          }}
          onBlur={() => setDraft(value)}
        />
      </div>
    </div>
  )
}
