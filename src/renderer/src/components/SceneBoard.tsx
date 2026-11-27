import { useMemo, useState } from 'react'
import { BookOpen, Flag, Route, X } from 'lucide-react'
import type { Chapter, ChapterStatus, ID } from '../../../shared/types'
import { CHAPTER_STATUSES } from '../../../shared/types'
import { useT } from '../stores/settings'
import { useWorkspace } from '../stores/workspace'
import { ENDING_COLORS } from '../utils/branching'

const DRAG_TYPE = 'application/x-koyomira-scene'

type Sort = 'order' | 'wordsAsc' | 'wordsDesc'

interface Filters {
  /** '' all, 'root' scenes without a chapter, otherwise the chapter id. */
  chapter: string
  status: ChapterStatus | ''
  route: string
  sort: Sort
}

const EVERYTHING: Filters = { chapter: '', status: '', route: '', sort: 'order' }

/** Scenes as cards, grouped by chapter, for seeing content and progress at a glance. */
export function SceneBoard({ onClose }: { onClose(): void }): React.JSX.Element {
  const t = useT()
  const chapters = useWorkspace((s) => s.chapters)
  const activeChapterId = useWorkspace((s) => s.activeChapterId)
  const openChapter = useWorkspace((s) => s.openChapter)
  const updateChapter = useWorkspace((s) => s.updateChapter)
  const reorderChapter = useWorkspace((s) => s.reorderChapter)
  const [filters, setFilters] = useState<Filters>(EVERYTHING)
  const [drag, setDrag] = useState<Chapter | null>(null)
  // Where the dragged card goes: before or after this card.
  const [drop, setDrop] = useState<{ id: ID; after: boolean } | null>(null)

  const { groups, routes, chapterOptions } = useMemo(() => {
    const byId = new Map(chapters.map((c) => [c.id, c]))
    const byParent = new Map<ID | null, Chapter[]>()
    for (const c of chapters) {
      if (c.kind !== 'scene') continue
      if (
        filters.chapter === 'root'
          ? c.parentId !== null
          : filters.chapter && c.parentId !== filters.chapter
      )
        continue
      if (filters.status && c.status !== filters.status) continue
      if (filters.route && c.routeName !== filters.route) continue
      byParent.set(c.parentId, [...(byParent.get(c.parentId) ?? []), c])
    }
    const list = [...byParent].map(([parentId, scenes]) => {
      const sorted = [...scenes].sort((a, b) =>
        filters.sort === 'wordsAsc'
          ? a.wordCount - b.wordCount
          : filters.sort === 'wordsDesc'
            ? b.wordCount - a.wordCount
            : a.orderIndex - b.orderIndex
      )
      return { parentId, title: (parentId && byId.get(parentId)?.title) || '', scenes: sorted }
    })
    list.sort((a, b) => {
      const pa = a.parentId ? (byId.get(a.parentId)?.orderIndex ?? 0) : -1
      const pb = b.parentId ? (byId.get(b.parentId)?.orderIndex ?? 0) : -1
      return pa - pb
    })
    return {
      groups: list,
      routes: [...new Set(chapters.map((c) => c.routeName).filter(Boolean))] as string[],
      chapterOptions: chapters.filter((c) => c.kind === 'chapter')
    }
  }, [chapters, filters])

  const siblings = (scene: Chapter): Chapter[] =>
    groups.find((g) => g.parentId === scene.parentId)?.scenes ?? []

  const finish = (): void => {
    setDrag(null)
    setDrop(null)
  }

  const dropCard = (target: Chapter, after: boolean): void => {
    const source = drag
    finish()
    // Order comes from the tree, so cards only move within their own chapter and in tree order.
    if (!source || source.parentId !== target.parentId || filters.sort !== 'order') return
    const list = siblings(target)
    const from = list.findIndex((c) => c.id === source.id)
    const at = list.findIndex((c) => c.id === target.id)
    const to = at + (after ? 1 : 0)
    if (from < 0 || to === from || to === from + 1) return
    void reorderChapter(source.id, to > from ? to - 1 : to)
  }

  const total = groups.reduce((n, g) => n + g.scenes.length, 0)

  return (
    <main className="editor board-page" data-tour="board-page">
      <div className="editor-head">
        <h2>{t('board.title')}</h2>
        <span className="flow-stats">{t('board.stats', { n: total })}</span>
        <select
          value={filters.chapter}
          aria-label={t('board.filterChapter')}
          onChange={(e) => setFilters((f) => ({ ...f, chapter: e.target.value }))}
        >
          <option value="">{t('board.allChapters')}</option>
          <option value="root">{t('board.rootScenes')}</option>
          {chapterOptions.map((c) => (
            <option key={c.id} value={c.id}>
              {c.title}
            </option>
          ))}
        </select>
        <select
          value={filters.status}
          aria-label={t('notes.status')}
          onChange={(e) =>
            setFilters((f) => ({ ...f, status: e.target.value as ChapterStatus | '' }))
          }
        >
          <option value="">{t('board.anyStatus')}</option>
          {CHAPTER_STATUSES.map((s) => (
            <option key={s} value={s}>
              {t(`status.${s}`)}
            </option>
          ))}
        </select>
        {routes.length > 0 && (
          <select
            value={filters.route}
            aria-label={t('marker.route')}
            onChange={(e) => setFilters((f) => ({ ...f, route: e.target.value }))}
          >
            <option value="">{t('board.anyRoute')}</option>
            {routes.map((r) => (
              <option key={r} value={r}>
                {r}
              </option>
            ))}
          </select>
        )}
        <select
          value={filters.sort}
          aria-label={t('board.sort')}
          onChange={(e) => setFilters((f) => ({ ...f, sort: e.target.value as Sort }))}
        >
          <option value="order">{t('board.sortOrder')}</option>
          <option value="wordsAsc">{t('board.sortWordsAsc')}</option>
          <option value="wordsDesc">{t('board.sortWordsDesc')}</option>
        </select>
        <button className="ghost" onClick={onClose}>
          <X />
          {t('common.close')}
        </button>
      </div>
      {total === 0 && <p className="muted board-empty">{t('board.empty')}</p>}
      <div className="board-groups">
        {groups.map((group) => (
          <section key={group.parentId ?? 'root'} className="board-group">
            <h3 className="board-group-title">
              {group.parentId ? <BookOpen /> : null}
              {group.title || t('board.rootScenes')}
              <span className="muted-inline">{group.scenes.length}</span>
            </h3>
            <div className="board-cards">
              {group.scenes.map((scene) => {
                const isDrop = drop?.id === scene.id
                const progress = scene.targetWords
                  ? Math.min(100, Math.round((scene.wordCount / scene.targetWords) * 100))
                  : null
                return (
                  <article
                    key={scene.id}
                    className={`scene-card ${scene.status} ${activeChapterId === scene.id ? 'active' : ''} ${
                      drag?.id === scene.id ? 'dragging' : ''
                    } ${isDrop && drop.after ? 'drop-after' : ''} ${isDrop && !drop.after ? 'drop-before' : ''}`}
                    draggable={filters.sort === 'order'}
                    onDragStart={(e) => {
                      e.dataTransfer.effectAllowed = 'move'
                      e.dataTransfer.setData(DRAG_TYPE, scene.id)
                      setDrag(scene)
                    }}
                    onDragEnd={finish}
                    onDragOver={(e) => {
                      if (!drag || !e.dataTransfer.types.includes(DRAG_TYPE)) return
                      e.preventDefault()
                      const r = e.currentTarget.getBoundingClientRect()
                      setDrop({ id: scene.id, after: e.clientY > r.top + r.height / 2 })
                    }}
                    onDragLeave={() => setDrop((d) => (d?.id === scene.id ? null : d))}
                    onDrop={(e) => {
                      if (!drag) return
                      e.preventDefault()
                      dropCard(scene, Boolean(drop?.id === scene.id && drop.after))
                    }}
                  >
                    <button
                      type="button"
                      className="scene-card-open"
                      onClick={() => void openChapter(scene.id)}
                      title={t('tree.open')}
                    >
                      <span className="scene-card-head">
                        <span
                          className={`status-dot ${scene.status}`}
                          title={t(`status.${scene.status}`)}
                        />
                        <span className="scene-card-title">{scene.title}</span>
                        {scene.routeName && (
                          <span className="marker-chip route">
                            <Route />
                            {scene.routeName}
                          </span>
                        )}
                        {scene.endingType && (
                          <span
                            className="marker-chip ending"
                            style={
                              { '--ending': ENDING_COLORS[scene.endingType] } as React.CSSProperties
                            }
                          >
                            <Flag />
                            {scene.endingName || t(`ending.${scene.endingType}`)}
                          </span>
                        )}
                      </span>
                      <span className="scene-card-summary">
                        {scene.summary || scene.notes || t('board.noSummary')}
                      </span>
                    </button>
                    <div className="scene-card-foot">
                      <span className="scene-card-words">
                        {t('common.words', { n: scene.wordCount })}
                        {scene.targetWords
                          ? ` / ${t('common.words', { n: scene.targetWords })}`
                          : ''}
                      </span>
                      {progress !== null && (
                        <span className="scene-progress">
                          <span className="scene-progress-bar">
                            <span style={{ width: `${progress}%` }} />
                          </span>
                        </span>
                      )}
                      <select
                        value={scene.status}
                        aria-label={t('notes.status')}
                        onClick={(e) => e.stopPropagation()}
                        onChange={(e) =>
                          void updateChapter(scene.id, { status: e.target.value as ChapterStatus })
                        }
                      >
                        {CHAPTER_STATUSES.map((s) => (
                          <option key={s} value={s}>
                            {t(`status.${s}`)}
                          </option>
                        ))}
                      </select>
                    </div>
                  </article>
                )
              })}
            </div>
          </section>
        ))}
      </div>
    </main>
  )
}
