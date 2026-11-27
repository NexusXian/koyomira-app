import { useEffect, useMemo, useState } from 'react'
import { createPortal } from 'react-dom'
import { Check, Pencil, Plus, Trash2, X } from 'lucide-react'
import type {
  Character,
  ID,
  PlotThread,
  PlotThreadInput,
  PlotThreadStatus
} from '../../../shared/types'
import { PLOT_THREAD_STATUSES } from '../../../shared/types'
import { useT } from '../stores/settings'
import { useThreads } from '../stores/threads'
import { useWorkspace } from '../stores/workspace'
import { scenesInOrder } from '../utils/branching'
import { Avatar } from './Avatar'
import { ScenePicker } from './ScenePicker'

type Editing = { mode: 'new' } | { mode: 'edit'; thread: PlotThread } | null

interface CheckItem {
  id: ID
  label: string
  group?: string
  character?: Character
}

/** Foreshadowing: what was planted where, when it should pay off, and whether it did. */
export function ThreadsPage({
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
  const openChapter = useWorkspace((s) => s.openChapter)
  const threads = useThreads((s) => s.threads)
  const load = useThreads((s) => s.load)
  const removeThread = useThreads((s) => s.remove)
  const [filter, setFilter] = useState<PlotThreadStatus | ''>('')
  const [editing, setEditing] = useState<Editing>(null)

  useEffect(() => {
    if (projectId) void load(projectId)
  }, [projectId, load])

  const byId = useMemo(() => new Map(chapters.map((c) => [c.id, c])), [chapters])
  const charactersById = useMemo(() => new Map(characters.map((c) => [c.id, c])), [characters])
  const { counts, progress } = useMemo(() => {
    const counts = { open: 0, planned: 0, resolved: 0, abandoned: 0 }
    for (const th of threads) counts[th.status]++
    // Abandoned threads are neither pending nor done, so they stay out of the progress.
    const active = threads.length - counts.abandoned
    return { counts, progress: active ? Math.round((counts.resolved / active) * 100) : 0 }
  }, [threads])
  const list = threads.filter((th) => !filter || th.status === filter)

  const open = async (id: ID | null): Promise<void> => {
    if (!id) return
    await openChapter(id)
    onOpenScene()
  }

  const sceneRef = (id: ID | null): React.JSX.Element => {
    const scene = id ? byId.get(id) : undefined
    if (!id) return <span className="muted-inline">{t('thread.nowhere')}</span>
    return (
      <button type="button" className="scene-end-link" onClick={() => void open(id)}>
        {scene?.title ?? t('scene.deleted')}
      </button>
    )
  }

  return (
    <main className="editor threads-page" data-tour="threads-page">
      <div className="editor-head">
        <h2>{t('thread.title')}</h2>
        <span className="thread-progress" title={t('thread.progressTitle', { n: progress })}>
          <span className="scene-progress-bar">
            <span style={{ width: `${progress}%` }} />
          </span>
          {progress}%
        </span>
        <div className="segmented" role="radiogroup" aria-label={t('thread.filter')}>
          <button
            type="button"
            role="radio"
            aria-checked={filter === ''}
            className={filter === '' ? 'selected' : ''}
            onClick={() => setFilter('')}
          >
            {t('thread.status.all')}
            <span className="muted-inline">{threads.length}</span>
          </button>
          {PLOT_THREAD_STATUSES.map((status) => (
            <button
              key={status}
              type="button"
              role="radio"
              aria-checked={filter === status}
              className={filter === status ? 'selected' : ''}
              onClick={() => setFilter(status)}
            >
              {t(`thread.status.${status}`)}
              <span className="muted-inline">{counts[status]}</span>
            </button>
          ))}
        </div>
        <button className="ghost" onClick={() => setEditing({ mode: 'new' })}>
          <Plus />
          {t('thread.new')}
        </button>
        <button className="ghost" onClick={onClose}>
          <X />
          {t('common.close')}
        </button>
      </div>
      <div className="threads-body">
        {threads.length === 0 && <p className="muted">{t('thread.empty')}</p>}
        {list.length === 0 && threads.length > 0 && (
          <p className="muted">{t('thread.noneInStatus')}</p>
        )}
        {list.map((th) => (
          <article key={th.id} className={`thread-card ${th.status}`}>
            <header className="thread-card-head">
              <span className={`badge thread-status ${th.status}`}>
                {t(`thread.status.${th.status}`)}
              </span>
              <h3>{th.title}</h3>
              <span className="row-actions always">
                <button
                  type="button"
                  className="icon-btn"
                  title={t('common.edit')}
                  aria-label={t('common.edit')}
                  onClick={() => setEditing({ mode: 'edit', thread: th })}
                >
                  <Pencil />
                </button>
                <button
                  type="button"
                  className="icon-btn danger"
                  title={t('common.delete')}
                  aria-label={t('common.delete')}
                  onClick={() => {
                    if (window.confirm(t('thread.confirmDelete', { name: th.title }))) {
                      void removeThread(th.id)
                    }
                  }}
                >
                  <Trash2 />
                </button>
              </span>
            </header>
            {th.description && <p className="thread-desc">{th.description}</p>}
            <dl className="thread-scenes">
              <dt>{t('thread.first')}</dt>
              <dd>{sceneRef(th.firstChapterId)}</dd>
              <dt>{t('thread.planned')}</dt>
              <dd>{sceneRef(th.plannedChapterId)}</dd>
              <dt>{t('thread.resolved')}</dt>
              <dd>{sceneRef(th.resolvedChapterId)}</dd>
            </dl>
            {th.links.some((l) => l.relation === 'related') && (
              <div className="thread-related">
                <span>{t('thread.related')}</span>
                {th.links
                  .filter((l) => l.relation === 'related')
                  .map((l) => (
                    <button
                      key={l.id}
                      type="button"
                      className="scene-end-link"
                      onClick={() => void open(l.chapterId)}
                    >
                      {byId.get(l.chapterId)?.title ?? t('scene.deleted')}
                    </button>
                  ))}
              </div>
            )}
            {th.characterIds.length > 0 && (
              <div className="thread-characters">
                {th.characterIds.map((id) => {
                  const c = charactersById.get(id)
                  return c ? (
                    <span key={id} className="thread-character" title={c.name}>
                      <Avatar character={c} size="small" />
                      {c.name}
                    </span>
                  ) : null
                })}
              </div>
            )}
            {th.notes && <p className="thread-notes">{th.notes}</p>}
          </article>
        ))}
      </div>
      {editing && (
        <ThreadForm
          key={editing.mode === 'edit' ? editing.thread.id : 'new'}
          initial={editing.mode === 'edit' ? editing.thread : undefined}
          onClose={() => setEditing(null)}
        />
      )}
    </main>
  )
}

function ThreadForm({
  initial,
  onClose
}: {
  initial?: PlotThread
  onClose(): void
}): React.JSX.Element {
  const t = useT()
  const createThread = useThreads((s) => s.create)
  const updateThread = useThreads((s) => s.update)
  const chapters = useWorkspace((s) => s.chapters)
  const characters = useWorkspace((s) => s.characters)
  const [form, setForm] = useState<PlotThreadInput>({
    title: initial?.title ?? '',
    description: initial?.description ?? '',
    status: initial?.status ?? 'open',
    firstChapterId: initial?.firstChapterId ?? null,
    plannedChapterId: initial?.plannedChapterId ?? null,
    resolvedChapterId: initial?.resolvedChapterId ?? null,
    notes: initial?.notes ?? '',
    characterIds: initial?.characterIds ?? [],
    relatedChapterIds:
      initial?.links.filter((l) => l.relation === 'related').map((l) => l.chapterId) ?? []
  })
  const [saving, setSaving] = useState(false)
  const scenes = useMemo(() => scenesInOrder(chapters), [chapters])
  const byId = useMemo(() => new Map(chapters.map((c) => [c.id, c])), [chapters])

  const toggle = (key: 'characterIds' | 'relatedChapterIds', id: ID): void =>
    setForm((f) => ({
      ...f,
      [key]: f[key].includes(id) ? f[key].filter((x) => x !== id) : [...f[key], id]
    }))
  const patch = (change: Partial<PlotThreadInput>): void => setForm((f) => ({ ...f, ...change }))

  const submit = async (e: React.FormEvent): Promise<void> => {
    e.preventDefault()
    if (!form.title.trim() || saving) return
    setSaving(true)
    const input = { ...form, title: form.title.trim() }
    const ok = initial ? await updateThread(initial.id, input) : await createThread(input)
    setSaving(false)
    if (ok) onClose()
  }

  const checklist = (
    key: 'characterIds' | 'relatedChapterIds',
    items: CheckItem[]
  ): React.JSX.Element => (
    <div className="check-list">
      {items.length === 0 && (
        <span className="form-hint">
          {t(key === 'characterIds' ? 'character.empty' : 'tree.empty')}
        </span>
      )}
      {items.map((item) => (
        <label key={item.id} className="check-item">
          <input
            type="checkbox"
            checked={form[key].includes(item.id)}
            onChange={() => toggle(key, item.id)}
          />
          {item.character && <Avatar character={item.character} size="small" />}
          <span className="check-label">{item.label}</span>
          {item.group && <span className="muted-inline">{item.group}</span>}
        </label>
      ))}
    </div>
  )

  return createPortal(
    <div className="modal-backdrop" onMouseDown={onClose}>
      <form
        className="modal thread-form"
        onMouseDown={(e) => e.stopPropagation()}
        onSubmit={(e) => void submit(e)}
        onKeyDown={(e) => e.key === 'Escape' && onClose()}
      >
        <label className="modal-title">{t(initial ? 'thread.edit' : 'thread.new')}</label>
        <label>
          {t('thread.name')}
          <input
            value={form.title}
            maxLength={200}
            autoFocus
            required
            onChange={(e) => patch({ title: e.target.value })}
          />
        </label>
        <div className="form-field">
          <span>{t('thread.statusLabel')}</span>
          <select
            value={form.status}
            onChange={(e) => patch({ status: e.target.value as PlotThreadStatus })}
          >
            {PLOT_THREAD_STATUSES.map((s) => (
              <option key={s} value={s}>
                {t(`thread.status.${s}`)}
              </option>
            ))}
          </select>
        </div>
        <label>
          {t('thread.description')}
          <textarea
            value={form.description}
            maxLength={5000}
            rows={3}
            onChange={(e) => patch({ description: e.target.value })}
          />
        </label>
        <div className="form-field">
          <span>{t('thread.first')}</span>
          <ScenePicker
            value={form.firstChapterId}
            onChange={(firstChapterId) => patch({ firstChapterId })}
            emptyLabel={t('thread.nowhere')}
            ariaLabel={t('thread.first')}
          />
        </div>
        <div className="form-field">
          <span>{t('thread.planned')}</span>
          <ScenePicker
            value={form.plannedChapterId}
            onChange={(plannedChapterId) => patch({ plannedChapterId })}
            emptyLabel={t('thread.nowhere')}
            ariaLabel={t('thread.planned')}
          />
        </div>
        <div className="form-field">
          <span>{t('thread.resolved')}</span>
          <ScenePicker
            value={form.resolvedChapterId}
            onChange={(resolvedChapterId) => patch({ resolvedChapterId })}
            emptyLabel={t('thread.nowhere')}
            ariaLabel={t('thread.resolved')}
          />
        </div>
        <div className="form-field">
          <span>{t('thread.related')}</span>
          {checklist(
            'relatedChapterIds',
            scenes.map((s) => ({
              id: s.id,
              label: s.title,
              group: (s.parentId && byId.get(s.parentId)?.title) || undefined
            }))
          )}
        </div>
        <div className="form-field">
          <span>{t('thread.characters')}</span>
          {checklist(
            'characterIds',
            characters.map((c) => ({ id: c.id, label: c.name, character: c }))
          )}
        </div>
        <label>
          {t('thread.notes')}
          <textarea
            value={form.notes}
            maxLength={5000}
            rows={3}
            onChange={(e) => patch({ notes: e.target.value })}
          />
        </label>
        <div className="row-actions modal-actions">
          <button type="button" onClick={onClose}>
            <X />
            {t('common.cancel')}
          </button>
          <button type="submit" className="primary" disabled={!form.title.trim() || saving}>
            <Check />
            {t(initial ? 'common.save' : 'common.create')}
          </button>
        </div>
      </form>
    </div>,
    document.body
  )
}
