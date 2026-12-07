import { useEffect, useMemo, useState } from 'react'
import { createPortal } from 'react-dom'
import {
  ArrowLeft,
  ArrowRight,
  BookOpen,
  Check,
  Pencil,
  Plus,
  SearchCheck,
  Sparkles,
  Trash2,
  X
} from 'lucide-react'
import type {
  ID,
  ScriptIssue,
  ScriptLine,
  ScriptLineDraft,
  SearchResult,
  Term,
  TermCategory,
  TermInput,
  TermLinkInput
} from '../../../shared/types'
import { FIELD_KIND, TERM_CATEGORIES } from '../../../shared/types'
import type { MessageKey } from '../../../shared/messages'
import { askAI, generateTermDescription } from '../ai/assistant'
import { useT } from '../stores/settings'
import { KIND_KEY, resultLabel } from '../stores/search'
import { useNav } from '../stores/nav'
import { useTerms } from '../stores/terms'
import { useWorkspace } from '../stores/workspace'
import { countTermUsage, RULE_NAME, RULE_SEVERITY, SCRIPT_RULES, type RuleId } from '../utils/lint'
import { MatchSnippet } from './SearchPanel'

const CATEGORY_KEY: Record<TermCategory, MessageKey> = {
  person: 'term.category.person',
  place: 'term.category.place',
  organization: 'term.category.organization',
  lore: 'term.category.lore',
  jargon: 'term.category.jargon',
  proper: 'term.category.proper'
}

const CUSTOM = '__custom__'
const TERM_RULES: readonly RuleId[] = ['termAlias', 'termCase']
const TERM_TARGET = 'term:'
const CHARACTER_TARGET = 'character:'

type Editing = { mode: 'new'; category: string } | { mode: 'edit'; term: Term } | null

/** One link as the references column shows it: from the selected entry, or to it from another. */
interface LinkRow {
  id: ID
  name: string
  /** Category of the linked entry; "Characters" for a character. */
  kind: string
  note: string
  /** out: a link from the selected entry; in: a link to it from another entry. */
  direction: 'out' | 'in'
  /** A glossary entry to open; null for characters, which have no page of their own. */
  target: ID | null
}

const splitAliases = (text: string): string[] => [
  ...new Set(
    text
      .split(/[,，、\n]/)
      .map((s) => s.trim())
      .filter(Boolean)
  )
]

const linkKey = (link: TermLinkInput): string =>
  link.relatedTermId
    ? `${TERM_TARGET}${link.relatedTermId}`
    : link.characterId
      ? `${CHARACTER_TARGET}${link.characterId}`
      : ''

const linkOf = (key: string): Pick<TermLinkInput, 'relatedTermId' | 'characterId'> =>
  key.startsWith(TERM_TARGET)
    ? { relatedTermId: key.slice(TERM_TARGET.length), characterId: null }
    : key.startsWith(CHARACTER_TARGET)
      ? { relatedTermId: null, characterId: key.slice(CHARACTER_TARGET.length) }
      : { relatedTermId: null, characterId: null }

const isCategory = (category: string): category is TermCategory =>
  (TERM_CATEGORIES as readonly string[]).includes(category)

/** An entry's own link points right; a link from another entry points left. */
const directionIcon = (direction: 'out' | 'in'): React.JSX.Element =>
  direction === 'in' ? <ArrowLeft /> : <ArrowRight />

/** The project's glossary: terms, their accepted spellings, and where the script deviates. */
export function TermsPage({
  onClose,
  onOpenScene
}: {
  onClose(): void
  onOpenScene(): void
}): React.JSX.Element {
  const t = useT()
  const projectId = useWorkspace((s) => s.activeProjectId)
  const chapters = useWorkspace((s) => s.chapters)
  const characters = useWorkspace((s) => s.characters)
  const variables = useWorkspace((s) => s.variables)
  const openChapter = useWorkspace((s) => s.openChapter)
  const requestFocusLine = useWorkspace((s) => s.requestFocusLine)
  const terms = useTerms((s) => s.terms)
  const load = useTerms((s) => s.load)
  const removeTerm = useTerms((s) => s.remove)
  const selectedId = useTerms((s) => s.focusId)
  const [editing, setEditing] = useState<Editing>(null)
  const [query, setQuery] = useState('')
  // Results belong to the project they were computed for and are hidden when it changes.
  const [saved, setSaved] = useState<{ projectId: ID; lines: ScriptLine[] } | null>(null)
  const [deviations, setDeviations] = useState<{ projectId: ID; issues: ScriptIssue[] } | null>(
    null
  )
  const [mentionState, setMentions] = useState<{
    id: ID
    projectId: ID
    items: SearchResult[]
  } | null>(null)

  useEffect(() => {
    if (projectId) void load(projectId)
  }, [projectId, load])

  const selected = terms.find((x) => x.id === selectedId) ?? null

  // Mentions are read from the saved project, so they are read again after every term change.
  useEffect(() => {
    if (!selectedId || !projectId) return
    let current = true
    void useTerms
      .getState()
      .references(selectedId)
      .then((items) => {
        if (current) setMentions({ id: selectedId, projectId, items })
      })
    return () => {
      current = false
    }
  }, [selectedId, projectId, terms])

  const loadLines = async (): Promise<ScriptLine[]> => {
    const id = useWorkspace.getState().activeProjectId
    if (!id) return []
    await useWorkspace.getState().flush()
    return window.api.lines.listProject(id)
  }

  const runCheck = async (): Promise<void> => {
    const active = useWorkspace.getState().activeProjectId
    if (!active) return
    const lines = await loadLines()
    setSaved({ projectId: active, lines })
    const byChapter = new Map<ID, ScriptLineDraft[]>()
    for (const line of lines) {
      byChapter.set(line.chapterId, [...(byChapter.get(line.chapterId) ?? []), line])
    }
    setDeviations({
      projectId: active,
      issues: SCRIPT_RULES.filter((r) => TERM_RULES.includes(r.id)).flatMap((r) =>
        r.check({
          chapters,
          linesByChapter: byChapter,
          characters,
          variables,
          terms,
          threads: [],
          t
        })
      )
    })
  }

  const lines = saved?.projectId === projectId ? saved.lines : null
  const found = deviations?.projectId === projectId ? deviations.issues : null
  const usage = useMemo(() => (lines ? countTermUsage(terms, lines) : null), [terms, lines])

  const groups = useMemo(() => {
    const q = query.trim().toLowerCase()
    const byCategory = new Map<string, Term[]>()
    for (const term of terms) {
      const haystack = [term.name, ...term.aliases, term.description, term.preferredForm]
        .join('\n')
        .toLowerCase()
      if (q && !haystack.includes(q)) continue
      byCategory.set(term.category, [...(byCategory.get(term.category) ?? []), term])
    }
    return [...byCategory]
  }, [terms, query])

  const categoryLabel = (category: string): string =>
    isCategory(category) ? t(CATEGORY_KEY[category]) : category

  // Links of the selected entry in both directions: the ones it carries, and the ones pointing at it.
  const links = useMemo<LinkRow[]>(() => {
    if (!selected) return []
    const kindOf = (category: string): string =>
      isCategory(category) ? t(CATEGORY_KEY[category]) : category
    const termById = new Map(terms.map((x) => [x.id, x]))
    return [
      ...selected.links.map((l) => {
        const target = l.relatedTermId ? termById.get(l.relatedTermId) : undefined
        return {
          id: l.id,
          name: target?.name ?? characters.find((c) => c.id === l.characterId)?.name ?? '?',
          kind: target ? kindOf(target.category) : t('search.kind.characters'),
          note: l.note,
          direction: 'out' as const,
          target: target?.id ?? null
        }
      }),
      ...terms.flatMap((other) =>
        other.links
          .filter((l) => l.relatedTermId === selected.id)
          .map((l) => ({
            id: l.id,
            name: other.name,
            kind: kindOf(other.category),
            note: l.note,
            direction: 'in' as const,
            target: other.id
          }))
      )
    ]
  }, [selected, terms, characters, t])

  const mentions =
    mentionState && mentionState.id === selectedId && mentionState.projectId === projectId
      ? mentionState.items
      : null
  const mentionGroups = useMemo(() => {
    const out: Array<{ key: string; title: string; items: SearchResult[] }> = []
    for (const r of mentions ?? []) {
      // Outside the script, results group by the part of the project they belong to.
      const key = r.chapterId ?? FIELD_KIND[r.field]
      const last = out[out.length - 1]
      if (last?.key === key) last.items.push(r)
      else
        out.push({
          key,
          title: r.chapterTitle || t(KIND_KEY[FIELD_KIND[r.field]]),
          items: [r]
        })
    }
    return out
  }, [mentions, t])

  const openReference = async (r: SearchResult): Promise<void> => {
    if (r.termId) {
      useTerms.getState().focus(r.termId)
      return
    }
    if (r.field === 'outline') {
      useNav.getState().setPage('outline')
      return
    }
    if (!r.chapterId) return
    await openChapter(r.sceneId ?? r.chapterId)
    if (r.lineId) requestFocusLine(r.lineId)
    onOpenScene()
  }
  const canOpen = (r: SearchResult): boolean =>
    Boolean(r.termId) || r.field === 'outline' || Boolean(r.chapterId)

  const open = async (issue: ScriptIssue): Promise<void> => {
    await openChapter(issue.chapterId)
    if (issue.lineId) requestFocusLine(issue.lineId)
    onOpenScene()
  }

  return (
    <main className="editor terms-page" data-tour="terms-page">
      <div className="editor-head">
        <h2>{t('term.title')}</h2>
        <input
          className="terms-search"
          value={query}
          placeholder={t('term.search')}
          onChange={(e) => setQuery(e.target.value)}
        />
        <button className="ghost" onClick={() => void runCheck()}>
          <SearchCheck />
          {t('term.check')}
        </button>
        <button className="ghost" onClick={() => setEditing({ mode: 'new', category: 'proper' })}>
          <Plus />
          {t('term.new')}
        </button>
        <button className="ghost" onClick={onClose}>
          <X />
          {t('common.close')}
        </button>
      </div>
      <div className="terms-body">
        <div className="terms-list">
          {terms.length === 0 && <p className="muted">{t('term.empty')}</p>}
          {groups.length === 0 && terms.length > 0 && (
            <p className="muted">{t('search.noResults')}</p>
          )}
          {groups.map(([category, list]) => (
            <section key={category} className="terms-group">
              <h3>
                <BookOpen />
                {categoryLabel(category)}
                <span className="muted-inline">{list.length}</span>
              </h3>
              <ul>
                {list.map((term) => (
                  <li
                    key={term.id}
                    className={`term-item ${term.id === selectedId ? 'selected' : ''}`}
                  >
                    <button
                      type="button"
                      className="term-main"
                      title={t('term.openReferences')}
                      aria-pressed={term.id === selectedId}
                      onClick={() => useTerms.getState().focus(term.id)}
                    >
                      <span className="term-name">{term.name}</span>
                      {term.preferredForm && term.preferredForm !== term.name && (
                        <span className="term-preferred">→ {term.preferredForm}</span>
                      )}
                      {term.aliases.length > 0 && (
                        <span className="term-aliases">
                          {t('term.aliasesLabel')}
                          {term.aliases.join('、')}
                        </span>
                      )}
                      {usage && (
                        <span className="term-usage" title={t('term.usageTitle')}>
                          {t('term.usage', { n: usage.get(term.id) ?? 0 })}
                        </span>
                      )}
                      {term.description && <span className="term-desc">{term.description}</span>}
                    </button>
                    <span className="row-actions always">
                      <button
                        type="button"
                        className="icon-btn"
                        title={t('common.edit')}
                        aria-label={t('common.edit')}
                        onClick={() => setEditing({ mode: 'edit', term })}
                      >
                        <Pencil />
                      </button>
                      <button
                        type="button"
                        className="icon-btn"
                        title={t('term.askAI', { name: term.name })}
                        aria-label={t('term.askAI', { name: term.name })}
                        onClick={() => {
                          // The chat column reads the entry that is focused here.
                          useTerms.getState().focus(term.id)
                          askAI()
                        }}
                      >
                        <Sparkles />
                      </button>
                      <button
                        type="button"
                        className="icon-btn danger"
                        title={t('common.delete')}
                        aria-label={t('common.delete')}
                        onClick={() => {
                          if (window.confirm(t('term.confirmDelete', { name: term.name })))
                            void removeTerm(term.id)
                        }}
                      >
                        <Trash2 />
                      </button>
                    </span>
                  </li>
                ))}
              </ul>
            </section>
          ))}
        </div>
        {selected && (
          <TermReferences
            category={categoryLabel(selected.category)}
            links={links}
            aliases={selected.aliases}
            description={selected.description}
            name={selected.name}
            groups={mentionGroups}
            loading={mentions === null}
            count={mentions?.length ?? 0}
            canOpen={canOpen}
            onOpen={(r) => void openReference(r)}
            onFocus={(id) => useTerms.getState().focus(id)}
            onClose={() => useTerms.getState().focus(null)}
          />
        )}
        <aside className="terms-side">
          <h3 className="flow-side-title">
            <SearchCheck />
            {t('term.checkTitle')}
          </h3>
          {!found && <p className="muted">{t('term.checkHint')}</p>}
          {found && found.length === 0 && <p className="muted">{t('term.checkClean')}</p>}
          <ul className="issue-list">
            {found?.map((issue) => (
              <li key={issue.id}>
                <button
                  type="button"
                  className={`issue-item ${RULE_SEVERITY[issue.ruleId as RuleId]}`}
                  onClick={() => void open(issue)}
                >
                  <span className="issue-scene">
                    {chapters.find((c) => c.id === issue.chapterId)?.title ?? '?'} ·{' '}
                    {t(RULE_NAME[issue.ruleId as RuleId])}
                  </span>
                  <span className="issue-text">{issue.message}</span>
                </button>
              </li>
            ))}
          </ul>
        </aside>
      </div>
      {editing && (
        <TermForm
          key={editing.mode === 'edit' ? editing.term.id : 'new'}
          initial={editing.mode === 'edit' ? editing.term : undefined}
          defaultCategory={editing.mode === 'new' ? editing.category : 'proper'}
          onClose={() => setEditing(null)}
        />
      )}
    </main>
  )
}

/** One glossary entry: its links to other entries and characters, and where it is mentioned. */
function TermReferences({
  name,
  category,
  aliases,
  description,
  links,
  groups,
  loading,
  count,
  canOpen,
  onOpen,
  onFocus,
  onClose
}: {
  name: string
  category: string
  aliases: string[]
  description: string
  links: LinkRow[]
  groups: Array<{ key: string; title: string; items: SearchResult[] }>
  loading: boolean
  count: number
  canOpen(r: SearchResult): boolean
  onOpen(r: SearchResult): void
  onFocus(id: ID): void
  onClose(): void
}): React.JSX.Element {
  const t = useT()
  return (
    <section className="term-refs" aria-label={name}>
      <header className="term-refs-head">
        <h3>
          {name}
          <span className="muted-inline">{category}</span>
        </h3>
        <button
          type="button"
          className="icon-btn"
          title={t('common.close')}
          aria-label={t('common.close')}
          onClick={onClose}
        >
          <X />
        </button>
        {aliases.length > 0 && (
          <span className="term-aliases">
            {t('term.aliasesLabel')}
            {aliases.join('、')}
          </span>
        )}
        {description && <p className="term-desc">{description}</p>}
      </header>
      <h4 className="term-section-title">{t('term.links.title')}</h4>
      {links.length === 0 && <p className="muted">{t('term.links.empty')}</p>}
      <ul className="term-links">
        {links.map((link) => {
          const target = link.target
          return (
            <li key={link.id}>
              {target ? (
                <button type="button" className="term-link" onClick={() => onFocus(target)}>
                  {directionIcon(link.direction)}
                  <span>{link.name}</span>
                  <span className="muted-inline">{link.kind}</span>
                  {link.note && <span className="term-link-note">{link.note}</span>}
                </button>
              ) : (
                <span className="term-link">
                  {directionIcon(link.direction)}
                  <span>{link.name}</span>
                  <span className="muted-inline">{link.kind}</span>
                  {link.note && <span className="term-link-note">{link.note}</span>}
                </span>
              )}
            </li>
          )
        })}
      </ul>
      <h4 className="term-section-title">
        {t('term.references.title')}
        <span className="muted-inline">{loading ? '' : count}</span>
      </h4>
      {loading ? (
        <p className="muted">{t('search.searching')}</p>
      ) : count === 0 ? (
        <p className="muted">{t('term.references.empty')}</p>
      ) : (
        <ul className="search-results">
          {groups.map((group) => (
            <li key={group.key} className="search-group">
              <div className="search-group-title">{group.title}</div>
              <ul>
                {group.items.map((r, i) => (
                  <li key={i}>
                    {canOpen(r) ? (
                      <button type="button" className="search-result" onClick={() => onOpen(r)}>
                        <span className="search-field">{resultLabel(r, t)}</span>
                        <span className="search-snippet">
                          <MatchSnippet content={r.content} start={r.matchStart} end={r.matchEnd} />
                        </span>
                      </button>
                    ) : (
                      <div className="search-result">
                        <span className="search-field">{resultLabel(r, t)}</span>
                        <span className="search-snippet">
                          <MatchSnippet content={r.content} start={r.matchStart} end={r.matchEnd} />
                        </span>
                      </div>
                    )}
                  </li>
                ))}
              </ul>
            </li>
          ))}
        </ul>
      )}
    </section>
  )
}

function TermForm({
  initial,
  defaultCategory,
  onClose
}: {
  initial?: Term
  defaultCategory: string
  onClose(): void
}): React.JSX.Element {
  const t = useT()
  const createTerm = useTerms((s) => s.create)
  const updateTerm = useTerms((s) => s.update)
  const terms = useTerms((s) => s.terms)
  const characters = useWorkspace((s) => s.characters)
  const projectId = useWorkspace((s) => s.activeProjectId)
  const builtIn = isCategory(initial?.category ?? defaultCategory)
  const [form, setForm] = useState<Omit<TermInput, 'links'>>({
    name: initial?.name ?? '',
    category: initial?.category ?? defaultCategory,
    description: initial?.description ?? '',
    aliases: initial?.aliases ?? [],
    preferredForm: initial?.preferredForm ?? ''
  })
  const [aliases, setAliases] = useState((initial?.aliases ?? []).join('、'))
  const [customCategory, setCustomCategory] = useState(builtIn ? '' : form.category)
  // A row without a target is dropped on save.
  const [links, setLinks] = useState<TermLinkInput[]>(() =>
    (initial?.links ?? []).map((l) => ({
      relatedTermId: l.relatedTermId,
      characterId: l.characterId,
      note: l.note
    }))
  )
  const [saving, setSaving] = useState(false)
  const [generating, setGenerating] = useState(false)
  const [aiError, setAiError] = useState<string | null>(null)

  const generate = async (): Promise<void> => {
    if (generating || !form.name.trim() || !projectId) return
    if (form.description.trim() && !window.confirm(t('term.ai.replaceConfirm'))) return
    const category = form.category === CUSTOM ? customCategory.trim() : form.category
    setGenerating(true)
    setAiError(null)
    try {
      const description = await generateTermDescription({
        projectId,
        termId: initial?.id ?? null,
        entry: form,
        links,
        categoryLabel: isCategory(category) ? t(CATEGORY_KEY[category]) : category,
        terms
      })
      // Text typed while the AI was working is kept.
      setForm((f) => (f.description === form.description ? { ...f, description } : f))
    } catch (err) {
      setAiError(err instanceof Error ? err.message : String(err))
    } finally {
      setGenerating(false)
    }
  }

  const submit = async (e: React.FormEvent): Promise<void> => {
    e.preventDefault()
    if (!form.name.trim() || saving) return
    setSaving(true)
    const category = form.category === CUSTOM ? customCategory.trim() : form.category
    const input: TermInput = {
      ...form,
      name: form.name.trim(),
      category,
      aliases: splitAliases(aliases),
      preferredForm: form.preferredForm.trim(),
      links: links
        .filter((l) => l.relatedTermId || l.characterId)
        .map((l) => ({ ...l, note: l.note.trim() }))
    }
    if (!input.category) {
      setSaving(false)
      return
    }
    const ok = initial ? await updateTerm(initial.id, input) : await createTerm(input)
    setSaving(false)
    if (ok) onClose()
  }

  return createPortal(
    <div className="modal-backdrop" onMouseDown={onClose}>
      <form
        className="modal term-form"
        onMouseDown={(e) => e.stopPropagation()}
        onSubmit={(e) => void submit(e)}
        onKeyDown={(e) => e.key === 'Escape' && onClose()}
      >
        <label className="modal-title">{t(initial ? 'term.edit' : 'term.new')}</label>
        <label>
          {t('term.name')}
          <input
            value={form.name}
            maxLength={200}
            autoFocus
            required
            onChange={(e) => setForm((f) => ({ ...f, name: e.target.value }))}
          />
        </label>
        <div className="form-field">
          <span>{t('term.category')}</span>
          <select
            value={builtIn ? form.category : CUSTOM}
            onChange={(e) => setForm((f) => ({ ...f, category: e.target.value }))}
          >
            {TERM_CATEGORIES.map((c) => (
              <option key={c} value={c}>
                {t(CATEGORY_KEY[c])}
              </option>
            ))}
            <option value={CUSTOM}>{t('term.category.custom')}</option>
          </select>
          {form.category === CUSTOM && (
            <input
              value={customCategory}
              maxLength={50}
              placeholder={t('term.category.customPlaceholder')}
              onChange={(e) => setCustomCategory(e.target.value)}
            />
          )}
        </div>
        <label>
          {t('term.preferredForm')}
          <input
            value={form.preferredForm}
            maxLength={200}
            placeholder={t('term.preferredFormPlaceholder')}
            onChange={(e) => setForm((f) => ({ ...f, preferredForm: e.target.value }))}
          />
        </label>
        <label>
          {t('term.aliases')}
          <input
            value={aliases}
            placeholder={t('term.aliasesPlaceholder')}
            onChange={(e) => setAliases(e.target.value)}
          />
        </label>
        <label>
          <span className="term-description-head">
            {t('term.description')}
            <button
              type="button"
              className="ghost"
              disabled={generating || !form.name.trim()}
              onClick={() => void generate()}
            >
              <Sparkles />
              {t(
                generating
                  ? 'term.ai.generating'
                  : form.description.trim()
                    ? 'term.ai.rewrite'
                    : 'term.ai.write'
              )}
            </button>
          </span>
          <textarea
            value={form.description}
            maxLength={5000}
            rows={3}
            onChange={(e) => setForm((f) => ({ ...f, description: e.target.value }))}
          />
          {aiError && (
            <span className="field-error" role="alert">
              {aiError}
            </span>
          )}
        </label>
        <div className="form-field">
          <span>{t('term.links.title')}</span>
          <ul className="term-link-edit">
            {links.map((link, i) => {
              // A target chosen in another row is left out, so none is linked twice.
              const taken = new Set(links.filter((_, j) => j !== i).map(linkKey))
              return (
                <li key={i}>
                  <select
                    value={linkKey(link)}
                    aria-label={t('term.links.title')}
                    onChange={(e) =>
                      setLinks((ls) =>
                        ls.map((x, j) =>
                          j === i ? { ...linkOf(e.target.value), note: x.note } : x
                        )
                      )
                    }
                  >
                    <option value="">{t('term.links.pick')}</option>
                    <optgroup label={t('term.title')}>
                      {terms
                        .filter((x) => x.id !== initial?.id && !taken.has(`${TERM_TARGET}${x.id}`))
                        .map((x) => (
                          <option key={x.id} value={`${TERM_TARGET}${x.id}`}>
                            {x.name}
                          </option>
                        ))}
                    </optgroup>
                    <optgroup label={t('search.kind.characters')}>
                      {characters
                        .filter((c) => !taken.has(`${CHARACTER_TARGET}${c.id}`))
                        .map((c) => (
                          <option key={c.id} value={`${CHARACTER_TARGET}${c.id}`}>
                            {c.name}
                          </option>
                        ))}
                    </optgroup>
                  </select>
                  <input
                    value={link.note}
                    maxLength={500}
                    placeholder={t('term.links.notePlaceholder')}
                    onChange={(e) =>
                      setLinks((ls) =>
                        ls.map((x, j) => (j === i ? { ...x, note: e.target.value } : x))
                      )
                    }
                  />
                  <button
                    type="button"
                    className="icon-btn danger"
                    title={t('common.delete')}
                    aria-label={t('common.delete')}
                    onClick={() => setLinks((ls) => ls.filter((_, j) => j !== i))}
                  >
                    <Trash2 />
                  </button>
                </li>
              )
            })}
          </ul>
          <button
            type="button"
            className="ghost term-link-add"
            onClick={() =>
              setLinks((ls) => [...ls, { relatedTermId: null, characterId: null, note: '' }])
            }
          >
            <Plus />
            {t('term.links.add')}
          </button>
        </div>
        <div className="row-actions modal-actions">
          <button type="button" onClick={onClose}>
            <X />
            {t('common.cancel')}
          </button>
          <button
            type="submit"
            className="primary"
            disabled={
              !form.name.trim() || saving || (form.category === CUSTOM && !customCategory.trim())
            }
          >
            <Check />
            {t(initial ? 'common.save' : 'common.create')}
          </button>
        </div>
      </form>
    </div>,
    document.body
  )
}
