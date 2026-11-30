import { Eye, Search, Users, X } from 'lucide-react'
import { useMemo, useState } from 'react'
import type { Character, ID } from '../../../../shared/types'
import { Avatar } from '../../components/Avatar'
import { useT } from '../../stores/settings'

export function AIRoleSelector({
  characters,
  selectedIds,
  onToggle,
  onSelectAll,
  onClear,
  onOpenCharacter
}: {
  characters: readonly Character[]
  selectedIds: readonly ID[]
  onToggle(id: ID): void
  onSelectAll(ids: ID[]): void
  onClear(): void
  onOpenCharacter(id: ID): void
}): React.JSX.Element {
  const t = useT()
  const [query, setQuery] = useState('')
  const selected = new Set(
    selectedIds.filter((id) => characters.some((character) => character.id === id))
  )
  const filtered = useMemo(() => {
    const search = query.trim().toLowerCase()
    return search
      ? characters.filter((character) =>
          `${character.name} ${character.speechStyle ?? ''} ${character.profile ?? ''}`
            .toLowerCase()
            .includes(search)
        )
      : characters
  }, [characters, query])

  return (
    <section className="ai-role-list">
      <div className="ai-role-list-head">
        <div>
          <h3>{t('ai.context.characters')}</h3>
          <span className="muted-inline">{t('ai.role.selectedCount', { n: selected.size })}</span>
        </div>
        <button type="button" className="icon-btn" title={t('ai.role.clear')} onClick={onClear}>
          <X />
        </button>
      </div>
      <div className="ai-role-search">
        <Search />
        <input
          value={query}
          placeholder={t('ai.role.search')}
          onChange={(event) => setQuery(event.target.value)}
        />
      </div>
      <div className="ai-role-bulk">
        <button
          type="button"
          className="ghost"
          disabled={filtered.length === 0}
          onClick={() => onSelectAll(filtered.map((character) => character.id))}
        >
          <Users />
          {t('ai.role.selectAll')}
        </button>
      </div>
      <div className="ai-role-list-scroll">
        {characters.length === 0 && (
          <div className="ai-empty-block">
            <Users />
            <p>{t('ai.role.empty')}</p>
            <small>{t('ai.role.emptyHint')}</small>
          </div>
        )}
        {characters.length > 0 && filtered.length === 0 && (
          <p className="muted">{t('ai.role.noMatch')}</p>
        )}
        <ul>
          {filtered.map((character) => {
            const checked = selected.has(character.id)
            return (
              <li key={character.id} className={`ai-role-item ${checked ? 'checked' : ''}`}>
                <label className="ai-role-item-main">
                  <input
                    type="checkbox"
                    checked={checked}
                    onChange={() => onToggle(character.id)}
                  />
                  <Avatar character={character} size="small" />
                  <span className="ai-role-item-text">
                    <span>{character.name}</span>
                    <small>
                      {character.speechStyle || character.profile || t('ai.character.empty')}
                    </small>
                  </span>
                </label>
                <button
                  type="button"
                  className="icon-btn"
                  title={t('ai.role.details')}
                  aria-label={t('ai.role.details')}
                  onClick={() => onOpenCharacter(character.id)}
                >
                  <Eye />
                </button>
              </li>
            )
          })}
        </ul>
      </div>
    </section>
  )
}
