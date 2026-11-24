import { useEffect, useMemo, useRef, useState } from 'react'
import type { Character, ID } from '../../../shared/types'
import { useT } from '../stores/settings'
import { Avatar } from './Avatar'

interface Props {
  characters: Character[]
  value: ID | null | undefined
  monologue: boolean
  onChange(characterId: ID | null, monologue: boolean): void
}

/**
 * Speaker selector for a dialogue line: type to filter, ↑/↓ to move, Enter to pick,
 * Shift+Enter toggles the character's inner monologue.
 */
export function SpeakerPicker({
  characters,
  value,
  monologue,
  onChange
}: Props): React.JSX.Element {
  const t = useT()
  const [open, setOpen] = useState(false)
  const current = characters.find((c) => c.id === value)
  const isMonologue = Boolean(current && monologue)

  return (
    <div className="speaker">
      <button
        type="button"
        className={`speaker-btn ${current ? '' : 'none'} ${isMonologue ? 'monologue' : ''}`}
        style={current ? ({ '--char-color': current.color } as React.CSSProperties) : undefined}
        onClick={() => setOpen((o) => !o)}
        title={t('speaker.title')}
      >
        <span className="speaker-name">{current ? current.name : t('speaker.pick')}</span>
        {isMonologue && <span className="speaker-tag">{t('speaker.monologue')}</span>}
      </button>
      {open && (
        <SpeakerMenu
          characters={characters}
          value={value ?? null}
          monologue={isMonologue}
          onPick={(id, asMonologue) => {
            onChange(id, Boolean(id) && asMonologue)
            setOpen(false)
          }}
          onClose={() => setOpen(false)}
        />
      )}
    </div>
  )
}

interface MenuProps {
  characters: Character[]
  value: ID | null
  monologue: boolean
  onPick(id: ID | null, monologue: boolean): void
  onClose(): void
}

function SpeakerMenu({
  characters,
  value,
  monologue,
  onPick,
  onClose
}: MenuProps): React.JSX.Element {
  const t = useT()
  const [query, setQuery] = useState('')
  const rootRef = useRef<HTMLDivElement>(null)

  const options = useMemo(() => {
    const q = query.trim().toLowerCase()
    const matched = q ? characters.filter((c) => c.name.toLowerCase().includes(q)) : characters
    return [
      ...matched.map((c) => ({ id: c.id as ID | null, character: c })),
      { id: null, character: null }
    ]
  }, [characters, query])

  const [highlight, setHighlight] = useState(() =>
    Math.max(
      0,
      options.findIndex((o) => o.id === value)
    )
  )
  const active = Math.min(highlight, options.length - 1)

  useEffect(() => {
    const onDown = (e: MouseEvent): void => {
      if (!rootRef.current?.contains(e.target as Node)) onClose()
    }
    document.addEventListener('mousedown', onDown)
    return () => document.removeEventListener('mousedown', onDown)
  }, [onClose])

  const onKeyDown = (e: React.KeyboardEvent): void => {
    if (e.key === 'ArrowDown') {
      e.preventDefault()
      setHighlight((active + 1) % options.length)
    } else if (e.key === 'ArrowUp') {
      e.preventDefault()
      setHighlight((active - 1 + options.length) % options.length)
    } else if (e.key === 'Enter') {
      e.preventDefault()
      const id = options[active].id
      onPick(id, e.shiftKey && !(id === value && monologue))
    } else if (e.key === 'Escape') {
      e.preventDefault()
      onClose()
    }
  }

  return (
    <div className="speaker-menu" ref={rootRef}>
      <input
        autoFocus
        value={query}
        placeholder={t('speaker.search')}
        onChange={(e) => {
          setQuery(e.target.value)
          setHighlight(0)
        }}
        onKeyDown={onKeyDown}
      />
      <ul role="listbox">
        {options.map((o, i) => (
          <li
            key={o.id ?? 'none'}
            role="option"
            aria-selected={o.id === value}
            className={`${i === active ? 'highlight' : ''} ${o.id === value ? 'selected' : ''}`}
            onMouseEnter={() => setHighlight(i)}
            onMouseDown={(e) => {
              e.preventDefault()
              onPick(o.id, false)
            }}
          >
            {o.character ? (
              <>
                <Avatar character={o.character} size="small" />
                <span className="speaker-option-name">{o.character.name}</span>
                <button
                  type="button"
                  tabIndex={-1}
                  className={`monologue-chip ${o.id === value && monologue ? 'on' : ''}`}
                  title={t('speaker.monologueHint')}
                  onMouseDown={(e) => {
                    e.preventDefault()
                    e.stopPropagation()
                    onPick(o.id, !(o.id === value && monologue))
                  }}
                >
                  {t('speaker.monologue')}
                </button>
              </>
            ) : (
              <span className="muted-inline">{t('speaker.none')}</span>
            )}
          </li>
        ))}
      </ul>
      {characters.length === 0 ? (
        <p className="muted">{t('speaker.noCharacters')}</p>
      ) : (
        <p className="muted speaker-hint">{t('speaker.monologueHint')}</p>
      )}
    </div>
  )
}
