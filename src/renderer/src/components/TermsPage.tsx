import { useEffect, useMemo, useState } from 'react'
import { createPortal } from 'react-dom'
import { BookOpen, Check, Pencil, Plus, SearchCheck, Trash2, X } from 'lucide-react'
import type {
  ID,
  ScriptIssue,
  ScriptLine,
  ScriptLineDraft,
  Term,
  TermCategory,
  TermInput
} from '../../../shared/types'
import { TERM_CATEGORIES } from '../../../shared/types'
import type { MessageKey } from '../../../shared/messages'
import { useT } from '../stores/settings'
import { useTerms } from '../stores/terms'
import { useWorkspace } from '../stores/workspace'
import { countTermUsage, RULE_NAME, RULE_SEVERITY, SCRIPT_RULES, type RuleId } from '../utils/lint'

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

type Editing = { mode: 'new'; category: string } | { mode: 'edit'; term: Term } | null

const splitAliases = (text: string): string[] => [
  ...new Set(
    text
      .split(/[,，、\n]/)
      .map((s) => s.trim())
      .filter(Boolean)
  )
]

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
  const [editing, setEditing] = useState<Editing>(null)
  const [query, setQuery] = useState('')
  // Results belong to the project they were computed for and are hidden when it changes.
  const [saved, setSaved] = useState<{ projectId: ID; lines: ScriptLine[] } | null>(null)
  const [deviations, setDeviations] = useState<{ projectId: ID; issues: ScriptIssue[] } | null>(
    null
  )

  useEffect(() => {
    if (projectId) void load(projectId)
  }, [projectId, load])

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
    (TERM_CATEGORIES as readonly string[]).includes(category)
      ? t(CATEGORY_KEY[category as TermCategory])
      : category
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
                  <li key={term.id} className="term-item">
                    <div className="term-main">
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
                    </div>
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
  const builtIn = (TERM_CATEGORIES as readonly string[]).includes(
    initial?.category ?? defaultCategory
  )
  const [form, setForm] = useState<TermInput>({
    name: initial?.name ?? '',
    category: initial?.category ?? defaultCategory,
    description: initial?.description ?? '',
    aliases: initial?.aliases ?? [],
    preferredForm: initial?.preferredForm ?? ''
  })
  const [aliases, setAliases] = useState((initial?.aliases ?? []).join('、'))
  const [customCategory, setCustomCategory] = useState(builtIn ? '' : form.category)
  const [saving, setSaving] = useState(false)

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
      preferredForm: form.preferredForm.trim()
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
          {t('term.description')}
          <textarea
            value={form.description}
            maxLength={5000}
            rows={3}
            onChange={(e) => setForm((f) => ({ ...f, description: e.target.value }))}
          />
        </label>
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
