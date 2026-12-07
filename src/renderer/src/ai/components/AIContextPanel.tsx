import { Check, ChevronDown, ChevronRight, Eye, Save, Search, Trash2, X } from 'lucide-react'
import { useState } from 'react'
import type { Character, ID } from '../../../../shared/types'
import { Avatar } from '../../components/Avatar'
import { askText } from '../../stores/prompt'
import { useT } from '../../stores/settings'
import { CONTEXT_TYPE_ICONS } from '../meta'
import { useAI } from '../store'
import type { AIContextGroup, AIContextType, AIContextReference } from '../types'

const TAG_LIMIT = 8

const DEFAULT_OPEN: Record<AIContextType, boolean> = {
  project: true,
  character: true,
  chapter: true,
  scene: true,
  line: true,
  outline: false,
  timeline: false,
  foreshadowing: false,
  glossary: false,
  variable: false
}

export function AIContextPanel({
  groups,
  lineRefs,
  characters,
  onOpenCharacter,
  onClose
}: {
  groups: readonly AIContextGroup[]
  lineRefs?: ReadonlyMap<string, AIContextReference>
  characters: readonly Character[]
  onOpenCharacter(id: ID): void
  onClose(): void
}): React.JSX.Element {
  const t = useT()
  const projectId = useAI((s) => s.projectId)
  const conversation = useAI(
    (s) => s.conversations.find((item) => item.id === s.activeConversationId) ?? null
  )
  const savedContexts = useAI((s) => s.savedContexts)
  const toggleContext = useAI((s) => s.toggleContext)
  const removeContext = useAI((s) => s.removeContext)
  const setContextIds = useAI((s) => s.setContextIds)
  const clearContext = useAI((s) => s.clearContext)
  const saveContext = useAI((s) => s.saveContext)
  const applyContext = useAI((s) => s.applyContext)
  const removeSavedContext = useAI((s) => s.removeSavedContext)
  const [query, setQuery] = useState('')
  const [open, setOpen] = useState<Record<AIContextType, boolean>>(DEFAULT_OPEN)

  const selectedIds = conversation?.contextIds ?? []
  const selectedSet = new Set(selectedIds)
  const allItems = groups.flatMap((group) => group.items)
  const byId = new Map(allItems.map((item) => [item.id, item]))
  const selected = selectedIds
    .map((id) => byId.get(id) ?? lineRefs?.get(id))
    .filter((item): item is AIContextReference => Boolean(item))
  const search = query.trim().toLowerCase()
  const visibleGroups = groups
    .map((group) => ({
      ...group,
      items: search
        ? group.items.filter((item) =>
            `${item.title} ${item.subtitle ?? ''}`.toLowerCase().includes(search)
          )
        : group.items
    }))
    .filter((group) => !search || group.items.length > 0)
  const saved = savedContexts.filter((item) => item.projectId === projectId)
  const characterById = new Map(characters.map((character) => [character.id, character]))

  const toggleGroup = (type: AIContextType): void => {
    setOpen((current) => ({ ...current, [type]: !current[type] }))
  }

  const toggleAll = (group: AIContextGroup): void => {
    const ids = group.items.map((item) => item.id)
    const allSelected = ids.every((id) => selectedSet.has(id))
    setContextIds(
      allSelected
        ? selectedIds.filter((id) => !ids.includes(id))
        : [...new Set([...selectedIds, ...ids])]
    )
  }

  const saveCurrent = async (): Promise<void> => {
    if (selected.length === 0) return
    const name = await askText(t('ai.context.savePrompt'), selected[0]?.title ?? '')
    if (name) saveContext(name)
  }

  return (
    <aside className="ai-context" aria-label={t('ai.context.title')} data-tour="ai-context-panel">
      <div className="ai-context-head">
        <div>
          <h2>{t('ai.context.title')}</h2>
          <p>{t('ai.context.subtitle')}</p>
        </div>
        <button
          type="button"
          className="icon-btn"
          title={t('ai.context.collapse')}
          aria-label={t('ai.context.collapse')}
          onClick={onClose}
        >
          <X />
        </button>
      </div>

      <div className="ai-context-current">
        <div className="ai-context-current-head">
          <span>
            {t('ai.context.current')}
            <strong>{t('ai.context.selected', { n: selected.length })}</strong>
          </span>
          <button
            type="button"
            className="ghost"
            disabled={selected.length === 0}
            onClick={clearContext}
          >
            {t('ai.context.clear')}
          </button>
        </div>
        {selected.length === 0 ? (
          <p className="muted">{t('ai.context.none')}</p>
        ) : (
          <div className="ai-context-tags">
            {selected.slice(0, TAG_LIMIT).map((item) => (
              <button
                key={item.id}
                type="button"
                className="ai-context-tag"
                title={t('ai.chat.removeContext', { name: item.title })}
                onClick={() => removeContext(item.id)}
              >
                {item.title}
                <X />
              </button>
            ))}
            {selected.length > TAG_LIMIT && (
              <span className="ai-context-tag more">
                {t('ai.context.more', { n: selected.length - TAG_LIMIT })}
              </span>
            )}
          </div>
        )}
      </div>

      <div className="ai-context-search">
        <Search />
        <input
          value={query}
          placeholder={t('ai.context.search')}
          onChange={(event) => setQuery(event.target.value)}
        />
        {query && (
          <button
            type="button"
            className="icon-btn"
            title={t('common.close')}
            aria-label={t('common.close')}
            onClick={() => setQuery('')}
          >
            <X />
          </button>
        )}
      </div>

      <div className="ai-context-scroll">
        {visibleGroups.length === 0 && <p className="muted">{t('ai.context.noMatch')}</p>}
        {visibleGroups.map((group) => {
          const Icon = CONTEXT_TYPE_ICONS[group.type]
          const expanded = search ? true : open[group.type]
          const selectedInGroup = group.items.filter((item) => selectedSet.has(item.id)).length
          const allSelected = group.items.length > 0 && selectedInGroup === group.items.length
          return (
            <section key={group.type} className="ai-context-group">
              <div className="ai-context-group-head">
                <button
                  type="button"
                  className="ai-context-group-toggle"
                  aria-expanded={expanded}
                  onClick={() => toggleGroup(group.type)}
                >
                  {expanded ? <ChevronDown /> : <ChevronRight />}
                  <Icon />
                  <span>{group.label}</span>
                  <span className="muted-inline">
                    {selectedInGroup}/{group.items.length}
                  </span>
                </button>
                <button
                  type="button"
                  className="ai-context-select-all"
                  disabled={group.items.length === 0}
                  onClick={() => toggleAll(group)}
                >
                  {t(allSelected ? 'ai.context.unselectAll' : 'ai.context.selectAll')}
                </button>
              </div>
              {expanded && group.items.length === 0 && (
                <p className="muted ai-context-empty">{t('ai.context.groupEmpty')}</p>
              )}
              {expanded && group.items.length > 0 && (
                <ul className="ai-context-list">
                  {group.items.map((item) => {
                    const checked = selectedSet.has(item.id)
                    const character =
                      item.type === 'character' ? characterById.get(item.targetId) : undefined
                    return (
                      <li key={item.id} className={`ai-context-item ${checked ? 'checked' : ''}`}>
                        <label className="ai-context-item-main">
                          <input
                            type="checkbox"
                            checked={checked}
                            onChange={() => toggleContext(item)}
                          />
                          {character && <Avatar character={character} size="small" />}
                          <span className="ai-context-item-text">
                            <span>{item.title}</span>
                            {item.subtitle && <small>{item.subtitle}</small>}
                          </span>
                        </label>
                        {item.type === 'character' && (
                          <button
                            type="button"
                            className="icon-btn ai-context-detail"
                            title={t('ai.context.details')}
                            aria-label={t('ai.context.details')}
                            onClick={() => onOpenCharacter(item.targetId)}
                          >
                            <Eye />
                          </button>
                        )}
                      </li>
                    )
                  })}
                </ul>
              )}
            </section>
          )
        })}
      </div>

      <div className="ai-context-saved">
        <div className="ai-context-saved-head">
          <span>{t('ai.context.saved')}</span>
          <button
            type="button"
            className="ghost"
            disabled={selected.length === 0}
            onClick={() => void saveCurrent()}
          >
            <Save />
            {t('ai.context.save')}
          </button>
        </div>
        {saved.length === 0 ? (
          <p className="muted">{t('ai.context.savedEmpty')}</p>
        ) : (
          <ul>
            {saved.map((item) => (
              <li key={item.id}>
                <span title={item.name}>{item.name}</span>
                <button
                  type="button"
                  className="icon-btn"
                  title={t('ai.context.apply')}
                  aria-label={t('ai.context.apply')}
                  onClick={() => applyContext(item.id)}
                >
                  <Check />
                </button>
                <button
                  type="button"
                  className="icon-btn danger"
                  title={t('ai.context.deleteSaved')}
                  aria-label={t('ai.context.deleteSaved')}
                  onClick={() => removeSavedContext(item.id)}
                >
                  <Trash2 />
                </button>
              </li>
            ))}
          </ul>
        )}
      </div>
    </aside>
  )
}
