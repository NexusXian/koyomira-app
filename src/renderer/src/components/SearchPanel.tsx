import { useMemo } from 'react'
import { createPortal } from 'react-dom'
import {
  CaseSensitive,
  ChevronDown,
  ChevronUp,
  Regex,
  TriangleAlert,
  WholeWord,
  X
} from 'lucide-react'
import type { ID, ReplaceItem, SearchResult, SearchField, SearchKind } from '../../../shared/types'
import { SEARCH_KINDS } from '../../../shared/types'
import type { MessageKey } from '../../../shared/messages'
import { useT } from '../stores/settings'
import { useSearch } from '../stores/search'
import { useWorkspace } from '../stores/workspace'
import { MenuButton } from './Menu'

const FIELD_KEY: Record<SearchField, MessageKey> = {
  'line.content': 'search.field.line',
  'line.stageTag': 'search.field.stageTag',
  'line.jumpNote': 'search.field.jumpNote',
  'option.text': 'search.field.option',
  'option.conditionNote': 'search.field.optionNote',
  'chapter.title': 'search.field.chapterTitle',
  'chapter.summary': 'search.field.chapterSummary',
  'chapter.notes': 'search.field.chapterNotes',
  'chapter.purpose': 'search.field.chapterPurpose',
  'chapter.storyTime': 'search.field.storyTime',
  'project.title': 'search.field.projectTitle',
  'project.subtitle': 'search.field.projectSubtitle',
  'project.description': 'search.field.projectDescription',
  outline: 'search.field.outline',
  'character.name': 'search.field.characterName',
  'character.firstPerson': 'search.field.firstPerson',
  'character.speechStyle': 'search.field.speechStyle',
  'character.profile': 'search.field.profile',
  'variable.name': 'search.field.variableName',
  'variable.description': 'search.field.variableDescription'
}

const KIND_KEY: Record<SearchKind, MessageKey> = {
  lines: 'search.kind.lines',
  chapters: 'search.kind.chapters',
  project: 'search.kind.project',
  outline: 'search.kind.outline',
  characters: 'search.kind.characters',
  variables: 'search.kind.variables'
}

const CONTEXT = 36
const PREVIEW_LIMIT = 300

/** Text around a match with the match itself marked. */
function snippet(content: string, start: number, end: number): React.JSX.Element {
  return (
    <>
      {start > CONTEXT && '…'}
      {content.slice(Math.max(0, start - CONTEXT), start)}
      <mark>{content.slice(start, end)}</mark>
      {content.slice(end, end + CONTEXT)}
      {end + CONTEXT < content.length && '…'}
    </>
  )
}

/** Project-wide find and replace, shown at the top of the script editor. */
export function SearchPanel(): React.JSX.Element {
  const t = useT()
  const s = useSearch()
  const requestFocusLine = useWorkspace((x) => x.requestFocusLine)
  const openChapter = useWorkspace((x) => x.openChapter)
  const activeBranchId = useWorkspace((x) => x.activeBranchId)
  const {
    query,
    replacement,
    caseSensitive,
    wholeWord,
    regex,
    kinds,
    results,
    searching,
    error,
    selected,
    notice,
    busy
  } = s

  const groups = useMemo(() => {
    const out: Array<{
      key: string
      title: string
      items: Array<{ index: number; r: SearchResult }>
    }> = []
    results.forEach((r, index) => {
      const key = r.chapterId ?? ''
      const last = out[out.length - 1]
      if (last?.key === key) last.items.push({ index, r })
      else
        out.push({ key, title: r.chapterTitle || t('search.otherResults'), items: [{ index, r }] })
    })
    return out
  }, [results, t])

  const open = async (index: number): Promise<void> => {
    s.select(index)
    const r = results[index]
    if (!r?.sceneId) return
    await openChapter(r.sceneId)
    if (r.lineId) requestFocusLine(r.lineId)
  }

  const step = (dir: 1 | -1): void => {
    if (!results.length) return
    const next =
      selected === null
        ? dir > 0
          ? 0
          : results.length - 1
        : (selected + dir + results.length) % results.length
    void open(next)
  }

  const label = (r: SearchResult): string => {
    if (r.field !== 'line.content') return t(FIELD_KEY[r.field])
    if (r.lineType === 'dialogue') {
      if (r.narration) return t('speaker.narration')
      return r.speaker ?? t('speaker.none')
    }
    return r.lineType ? t(`line.${r.lineType}`) : t('search.field.line')
  }
  const canReplace = selected !== null && results[selected]?.lineId && !busy
  const scopeItems = (['scene', 'chapter', 'project'] as const).map((scope) => ({
    key: scope,
    label: t(`search.replaceIn.${scope}`),
    onSelect: () => void s.requestReplace(scope)
  }))

  return (
    <div className="search-panel" role="search">
      <div className="search-row">
        <input
          className="search-query"
          autoFocus
          value={query}
          spellCheck={false}
          placeholder={t('search.placeholder')}
          onChange={(e) => s.set({ query: e.target.value })}
          onKeyDown={(e) => {
            if (e.key === 'Enter') {
              e.preventDefault()
              step(e.shiftKey ? -1 : 1)
            } else if (e.key === 'Escape') {
              s.show(false)
            }
          }}
        />
        <button
          type="button"
          className={`icon-btn toggle ${caseSensitive ? 'active' : ''}`}
          aria-pressed={caseSensitive}
          title={t('search.caseSensitive')}
          onClick={() => s.set({ caseSensitive: !caseSensitive })}
        >
          <CaseSensitive />
        </button>
        <button
          type="button"
          className={`icon-btn toggle ${wholeWord ? 'active' : ''}`}
          aria-pressed={wholeWord}
          title={t('search.wholeWord')}
          onClick={() => s.set({ wholeWord: !wholeWord })}
        >
          <WholeWord />
        </button>
        <button
          type="button"
          className={`icon-btn toggle ${regex ? 'active' : ''}`}
          aria-pressed={regex}
          title={t('search.regex')}
          onClick={() => s.set({ regex: !regex })}
        >
          <Regex />
        </button>
        <span className="search-sep" />
        <input
          className="search-replace"
          value={replacement}
          spellCheck={false}
          placeholder={t('search.replacePlaceholder')}
          onChange={(e) => s.set({ replacement: e.target.value })}
          onKeyDown={(e) => {
            if (e.key === 'Enter') {
              e.preventDefault()
              void s.replaceSelected()
            }
          }}
        />
        <button type="button" disabled={!canReplace} onClick={() => void s.replaceSelected()}>
          {t('search.replace')}
        </button>
        {activeBranchId ? (
          <button
            type="button"
            className="ghost"
            disabled
            title={t('search.branchReplaceDisabled')}
          >
            {t('search.replaceAll')}
            <ChevronDown />
          </button>
        ) : (
          <MenuButton className="ghost" title={t('search.replaceAll')} items={scopeItems}>
            {t('search.replaceAll')}
            <ChevronDown />
          </MenuButton>
        )}
        <span className="search-count">
          {searching ? t('search.searching') : t('search.count', { n: results.length })}
        </span>
        <button
          type="button"
          className="icon-btn"
          title={t('common.close')}
          aria-label={t('common.close')}
          onClick={() => s.show(false)}
        >
          <X />
        </button>
      </div>
      <div className="search-kinds">
        {SEARCH_KINDS.map((kind) => (
          <button
            key={kind}
            type="button"
            className={`chip ${(kinds ?? SEARCH_KINDS).includes(kind) ? 'on' : ''}`}
            aria-pressed={(kinds ?? SEARCH_KINDS).includes(kind)}
            onClick={() => s.toggleKind(kind)}
          >
            {t(KIND_KEY[kind])}
          </button>
        ))}
      </div>
      {error && (
        <div className="search-message error" role="alert">
          <TriangleAlert />
          {error}
        </div>
      )}
      {notice && (
        <div className="search-message">
          {notice}
          <button
            type="button"
            className="icon-btn"
            onClick={s.clearNotice}
            aria-label={t('common.close')}
          >
            <X />
          </button>
        </div>
      )}
      {query.trim() !== '' && !error && !searching && results.length === 0 && (
        <p className="muted search-empty">{t('search.noResults')}</p>
      )}
      <ul className="search-results">
        {groups.map((group) => (
          <li key={group.key} className="search-group">
            <div className="search-group-title">{group.title}</div>
            <ul>
              {group.items.map(({ index, r }) => (
                <li key={index}>
                  <button
                    type="button"
                    className={`search-result ${selected === index ? 'selected' : ''}`}
                    onClick={() => void open(index)}
                  >
                    <span className="search-field">{label(r)}</span>
                    <span className="search-snippet">
                      {snippet(r.content, r.matchStart, r.matchEnd)}
                    </span>
                  </button>
                </li>
              ))}
            </ul>
          </li>
        ))}
      </ul>
      <div className="search-hint">
        <ChevronUp />
        <ChevronDown />
        {t('search.navigationHint')}
      </div>
      {s.request && (
        <ReplacePreviewDialog
          matches={s.request.matches}
          items={s.request.items}
          snapshotCount={s.request.snapshotCount}
          busy={busy}
          onCancel={s.cancelReplace}
          onConfirm={() => void s.confirmReplace()}
        />
      )}
    </div>
  )
}

/** Shows what a batch replacement changes before it runs. */
function ReplacePreviewDialog({
  matches,
  items,
  snapshotCount,
  busy,
  onCancel,
  onConfirm
}: {
  matches: number
  items: ReplaceItem[]
  snapshotCount: number
  busy: boolean
  onCancel(): void
  onConfirm(): void
}): React.JSX.Element {
  const t = useT()
  const sceneTitle = useMemo(() => {
    const titles = new Map<ID, string>()
    for (const i of items) titles.set(i.chapterId, i.chapterTitle)
    return titles
  }, [items])
  const first = (item: ReplaceItem): { before: string; after: string } => {
    // Highlights the first changed place by comparing the two texts.
    let start = 0
    while (start < item.before.length && item.before[start] === item.after[start]) start++
    let endB = item.before.length
    let endA = item.after.length
    while (endB > start && endA > start && item.before[endB - 1] === item.after[endA - 1]) {
      endB--
      endA--
    }
    return {
      before:
        item.before.slice(Math.max(0, start - 30), start) +
        '【' +
        item.before.slice(start, endB) +
        '】' +
        item.before.slice(endB, endB + 30),
      after:
        item.after.slice(Math.max(0, start - 30), start) +
        '【' +
        item.after.slice(start, endA) +
        '】' +
        item.after.slice(endA, endA + 30)
    }
  }
  return createPortal(
    <div className="modal-backdrop" onMouseDown={onCancel}>
      <div
        className="modal replace-preview"
        onMouseDown={(e) => e.stopPropagation()}
        onKeyDown={(e) => e.key === 'Escape' && onCancel()}
        role="dialog"
        aria-label={t('search.previewTitle')}
      >
        <label className="modal-title">{t('search.previewTitle')}</label>
        <p className="form-hint">
          {snapshotCount
            ? t('search.previewSummarySnapshots', { n: matches, scenes: snapshotCount })
            : t('search.previewSummary', { n: matches })}
        </p>
        {items.length === 0 ? (
          <p className="muted">{t('search.previewNothing')}</p>
        ) : (
          <ul className="replace-list">
            {items.slice(0, PREVIEW_LIMIT).map((item, i) => (
              <li key={i}>
                <span className="replace-where">
                  {sceneTitle.get(item.chapterId)}
                  {item.matches > 1 && ` · ×${item.matches}`}
                </span>
                <del>{first(item).before}</del>
                <ins>{first(item).after}</ins>
              </li>
            ))}
          </ul>
        )}
        {items.length > PREVIEW_LIMIT && (
          <p className="muted">{t('search.previewMore', { n: items.length - PREVIEW_LIMIT })}</p>
        )}
        <div className="row-actions modal-actions">
          <button type="button" onClick={onCancel}>
            <X />
            {t('common.cancel')}
          </button>
          <button
            type="button"
            className="primary"
            disabled={busy || matches === 0}
            onClick={onConfirm}
          >
            {t('search.applyReplace')}
          </button>
        </div>
      </div>
    </div>,
    document.body
  )
}
