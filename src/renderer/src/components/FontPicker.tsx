import { Check, ChevronDown, RefreshCw, Search } from 'lucide-react'
import { useEffect, useLayoutEffect, useRef, useState, type KeyboardEvent } from 'react'
import { createPortal } from 'react-dom'
import {
  EDITOR_FONTS,
  EDITOR_FONT_STACKS,
  editorFontStack,
  type EditorFont
} from '../../../shared/settings'
import { useT } from '../stores/settings'

let fontsPromise: Promise<string[]> | null = null

function loadFonts(refresh = false): Promise<string[]> {
  if (refresh) fontsPromise = null
  fontsPromise ??= window.api.fonts.list(refresh).catch(() => [])
  return fontsPromise
}

interface Props {
  value: string
  onChange(font: string): void
}

/** A searchable list of preset and installed fonts, each row drawn in its own face. */
export function FontPicker({ value, onChange }: Props): React.JSX.Element {
  const t = useT()
  const [open, setOpen] = useState(false)
  const [anchor, setAnchor] = useState<DOMRect | null>(null)
  const [fonts, setFonts] = useState<string[]>([])
  const [loading, setLoading] = useState(true)
  const [query, setQuery] = useState('')
  const triggerRef = useRef<HTMLButtonElement>(null)
  const panelRef = useRef<HTMLDivElement>(null)
  const searchRef = useRef<HTMLInputElement>(null)

  useEffect(() => {
    if (!open) return
    let alive = true
    void loadFonts().then((list) => {
      if (!alive) return
      setFonts(list)
      setLoading(false)
    })
    return () => {
      alive = false
    }
  }, [open])

  useEffect(() => {
    if (!open) return
    const frame = requestAnimationFrame(() => searchRef.current?.focus())
    const onDown = (e: MouseEvent): void => {
      const target = e.target as Node
      if (panelRef.current?.contains(target) || triggerRef.current?.contains(target)) return
      setOpen(false)
    }
    const onKey = (e: globalThis.KeyboardEvent): void => {
      if (e.key !== 'Escape') return
      e.stopPropagation()
      setOpen(false)
      triggerRef.current?.focus()
    }
    document.addEventListener('mousedown', onDown)
    window.addEventListener('keydown', onKey, true)
    return () => {
      cancelAnimationFrame(frame)
      document.removeEventListener('mousedown', onDown)
      window.removeEventListener('keydown', onKey, true)
    }
  }, [open])

  // Keeps the panel under the trigger and inside the window, even while the list grows.
  useLayoutEffect(() => {
    const panel = panelRef.current
    if (!panel || !anchor) return
    const margin = 8
    const { width, height } = panel.getBoundingClientRect()
    let left = anchor.right - width
    left = Math.max(margin, Math.min(left, window.innerWidth - width - margin))
    let top = anchor.bottom + 4
    if (top + height > window.innerHeight - margin) top = Math.max(margin, anchor.top - height - 4)
    panel.style.left = `${left}px`
    panel.style.top = `${top}px`
  }, [anchor, fonts, loading, query])

  const presetLabel = (id: EditorFont): string => t(`settings.font.${id}`)
  const currentLabel = value in EDITOR_FONT_STACKS ? presetLabel(value as EditorFont) : value
  const q = query.trim().toLowerCase()
  const presets = EDITOR_FONTS.filter((id) => !q || presetLabel(id).toLowerCase().includes(q))
  const installed = fonts.filter((name) => !q || name.toLowerCase().includes(q))

  const choose = (font: string): void => {
    onChange(font)
    setOpen(false)
    setQuery('')
  }

  const rescan = async (): Promise<void> => {
    setLoading(true)
    const list = await loadFonts(true)
    setFonts(list)
    setLoading(false)
  }

  const onSearchKey = (e: KeyboardEvent<HTMLInputElement>): void => {
    if (e.key !== 'Enter') return
    const first = installed[0] ?? presets[0]
    if (!first) return
    e.preventDefault()
    choose(first)
  }

  return (
    <>
      <button
        ref={triggerRef}
        type="button"
        className="font-picker-trigger"
        aria-haspopup="listbox"
        aria-expanded={open}
        onClick={() => {
          setAnchor(triggerRef.current?.getBoundingClientRect() ?? null)
          setOpen((v) => !v)
          setQuery('')
        }}
      >
        <span style={{ fontFamily: editorFontStack(value) }}>{currentLabel}</span>
        <ChevronDown />
      </button>
      {open &&
        createPortal(
          <div
            ref={panelRef}
            className="font-picker-panel"
            role="dialog"
            aria-label={t('settings.fontFamily')}
          >
            <div className="font-picker-search">
              <Search />
              <input
                ref={searchRef}
                value={query}
                placeholder={t('settings.fontSearch')}
                aria-label={t('settings.fontSearch')}
                onChange={(e) => setQuery(e.target.value)}
                onKeyDown={onSearchKey}
              />
              <button
                type="button"
                className="icon-btn"
                title={t('settings.fontRescan')}
                aria-label={t('settings.fontRescan')}
                disabled={loading}
                onClick={() => void rescan()}
              >
                <RefreshCw className={loading ? 'spin' : ''} />
              </button>
            </div>
            <div className="font-picker-list" role="listbox" aria-label={t('settings.fontFamily')}>
              {presets.length > 0 && (
                <>
                  <div className="font-picker-label">{t('settings.fontPresets')}</div>
                  {presets.map((id) => (
                    <button
                      key={id}
                      type="button"
                      role="option"
                      aria-selected={value === id}
                      className={`font-picker-item ${value === id ? 'selected' : ''}`}
                      style={{ fontFamily: EDITOR_FONT_STACKS[id] }}
                      onClick={() => choose(id)}
                    >
                      <span>{presetLabel(id)}</span>
                      {value === id && <Check />}
                    </button>
                  ))}
                </>
              )}
              <div className="font-picker-label">{t('settings.fontInstalled')}</div>
              {loading && <div className="font-picker-note">{t('settings.fontLoading')}</div>}
              {!loading && installed.length === 0 && (
                <div className="font-picker-note">
                  {q ? t('settings.fontEmpty') : t('settings.fontNoFonts')}
                </div>
              )}
              {installed.map((name) => (
                <button
                  key={name}
                  type="button"
                  role="option"
                  aria-selected={value === name}
                  className={`font-picker-item ${value === name ? 'selected' : ''}`}
                  style={{ fontFamily: editorFontStack(name) }}
                  onClick={() => choose(name)}
                >
                  <span>{name}</span>
                  {value === name && <Check />}
                </button>
              ))}
            </div>
          </div>,
          document.body
        )}
    </>
  )
}
