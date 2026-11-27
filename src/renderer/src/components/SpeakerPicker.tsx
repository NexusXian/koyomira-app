import { useEffect, useMemo, useRef, useState } from 'react'
import type { Character, ID } from '../../../shared/types'
import { useT } from '../stores/settings'
import { Avatar } from './Avatar'

interface Props {
  characters: Character[]
  value: ID | null | undefined
  monologue: boolean
  narration: boolean
  onChange(characterId: ID | null, monologue: boolean, narration: boolean): void
}

/**
 * Speaker selector for a dialogue line: type to filter, ↑/↓ to move, Enter to pick,
 * Shift+Enter toggles the character's inner monologue. Narration and no speaker are
 * separate choices at the end of the list.
 */
export function SpeakerPicker({
  characters,
  value,
  monologue,
  narration,
  onChange
}: Props): React.JSX.Element {
  const t = useT()
  const [open, setOpen] = useState(false)
  const current = characters.find((c) => c.id === value)
  const isMonologue = Boolean(current && monologue)
  const isNarration = Boolean(!current && narration)

  return (
    <div className="speaker">
      <button
        type="button"
        className={`speaker-btn ${current ? '' : 'none'} ${isMonologue ? 'monologue' : ''} ${
          isNarration ? 'narration' : ''
        }`}
        style={current ? ({ '--char-color': current.color } as React.CSSProperties) : undefined}
        onClick={() => setOpen((o) => !o)}
        title={t('speaker.title')}
      >
        <span className="speaker-name">
          {current ? current.name : t(isNarration ? 'speaker.narration' : 'speaker.none')}
        </span>
        {isMonologue && <span className="speaker-tag">{t('speaker.monologue')}</span>}
      </button>
      {open && (
        <SpeakerMenu
          characters={characters}
          value={value ?? null}
          monologue={isMonologue}
          narration={isNarration}
          onPick={(id, asMonologue, asNarration) => {
            onChange(id, Boolean(id) && asMonologue, !id && asNarration)
            setOpen(false)
          }}
          onClose={() => setOpen(false)}
        />
      )}
    </div>
  )
}

type MenuOption =
  { kind: 'character'; character: Character } | { kind: 'narration' } | { kind: 'none' }

interface MenuProps {
  characters: Character[]
  value: ID | null
  monologue: boolean
  narration: boolean
  onPick(id: ID | null, monologue: boolean, narration: boolean): void
  onClose(): void
}

function SpeakerMenu({
  characters,
  value,
  monologue,
  narration,
  onPick,
  onClose
}: MenuProps): React.JSX.Element {
  const t = useT()
  const [query, setQuery] = useState('')
  const rootRef = useRef<HTMLDivElement>(null)

  const options = useMemo<MenuOption[]>(() => {
    const q = query.trim().toLowerCase()
    const matched = q ? characters.filter((c) => c.name.toLowerCase().includes(q)) : characters
    return [
      ...matched.map((c): MenuOption => ({ kind: 'character', character: c })),
      { kind: 'narration' },
      { kind: 'none' }
    ]
  }, [characters, query])

  const isSelected = (o: MenuOption): boolean =>
    o.kind === 'character'
      ? o.character.id === value
      : o.kind === 'narration'
        ? !value && narration
        : !value && !narration

  const [highlight, setHighlight] = useState(() => Math.max(0, options.findIndex(isSelected)))
  const active = Math.min(highlight, options.length - 1)

  useEffect(() => {
    const onDown = (e: MouseEvent): void => {
      if (!rootRef.current?.contains(e.target as Node)) onClose()
    }
    document.addEventListener('mousedown', onDown)
    return () => document.removeEventListener('mousedown', onDown)
  }, [onClose])

  const pick = (o: MenuOption, asMonologue: boolean): void => {
    if (o.kind === 'character') {
      onPick(o.character.id, asMonologue && !(o.character.id === value && monologue), false)
    } else {
      onPick(null, false, o.kind === 'narration')
    }
  }

  const onKeyDown = (e: React.KeyboardEvent): void => {
    if (e.key === 'ArrowDown') {
      e.preventDefault()
      setHighlight((active + 1) % options.length)
    } else if (e.key === 'ArrowUp') {
      e.preventDefault()
      setHighlight((active - 1 + options.length) % options.length)
    } else if (e.key === 'Enter') {
      e.preventDefault()
      pick(options[active], e.shiftKey)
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
            key={o.kind === 'character' ? o.character.id : o.kind}
            role="option"
            aria-selected={isSelected(o)}
            className={`${i === active ? 'highlight' : ''} ${isSelected(o) ? 'selected' : ''}`}
            onMouseEnter={() => setHighlight(i)}
            onMouseDown={(e) => {
              e.preventDefault()
              pick(o, false)
            }}
          >
            {o.kind === 'character' ? (
              <>
                <Avatar character={o.character} size="small" />
                <span className="speaker-option-name">{o.character.name}</span>
                <button
                  type="button"
                  tabIndex={-1}
                  className={`monologue-chip ${o.character.id === value && monologue ? 'on' : ''}`}
                  title={t('speaker.monologueHint')}
                  onMouseDown={(e) => {
                    e.preventDefault()
                    e.stopPropagation()
                    onPick(o.character.id, !(o.character.id === value && monologue), false)
                  }}
                >
                  {t('speaker.monologue')}
                </button>
              </>
            ) : (
              <span className="muted-inline">
                {t(o.kind === 'narration' ? 'speaker.narration' : 'speaker.none')}
              </span>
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
