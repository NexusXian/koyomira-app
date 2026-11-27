import { useMemo, useState } from 'react'
import type { Annotation, AnnotationStatus, ID } from '../../../shared/types'
import { ANNOTATION_STATUSES } from '../../../shared/types'
import { useAnnotations } from '../stores/annotations'
import { useT } from '../stores/settings'
import { useWorkspace } from '../stores/workspace'
import { scenesInOrder } from '../utils/branching'
import { AnnotationCard } from './AnnotationCard'
import { PanelSection } from './PanelSection'

/** Every note on the project, in the side panel; the open scene's notes come first. */
export function AnnotationPanel(): React.JSX.Element {
  const t = useT()
  const chapters = useWorkspace((s) => s.chapters)
  const activeChapterId = useWorkspace((s) => s.activeChapterId)
  const lines = useWorkspace((s) => s.lines)
  const openChapter = useWorkspace((s) => s.openChapter)
  const requestFocusLine = useWorkspace((s) => s.requestFocusLine)
  const annotations = useAnnotations((s) => s.annotations)
  const show = useAnnotations((s) => s.show)
  // The to-do list is what the panel is for; done notes are one choice away.
  const [filter, setFilter] = useState<AnnotationStatus | ''>('open')

  // Notes of the open scene follow the editor at once; the others rely on what main last reported.
  const lineIds = useMemo(() => new Set(lines.map((l) => l.id)), [lines])
  const lineGone = (a: Annotation): boolean =>
    a.lineId !== null && (a.chapterId === activeChapterId ? !lineIds.has(a.lineId) : !a.anchored)

  const titles = useMemo(() => new Map(chapters.map((c) => [c.id, c.title])), [chapters])
  const order = useMemo(
    () => new Map<ID, number>(scenesInOrder(chapters).map((c, i) => [c.id, i])),
    [chapters]
  )
  const counts = useMemo(() => {
    const counts: Record<AnnotationStatus, number> = { open: 0, done: 0 }
    for (const a of annotations) counts[a.status]++
    return counts
  }, [annotations])
  const groups = useMemo(() => {
    // The open scene first, then reading order; scenes no longer in the tree sort last.
    const rank = (id: ID): number =>
      id === activeChapterId ? -1 : (order.get(id) ?? Number.MAX_SAFE_INTEGER)
    const sorted = [...annotations].sort(
      (x, y) => rank(x.chapterId) - rank(y.chapterId) || x.createdAt - y.createdAt
    )
    const out: Array<{ chapterId: ID; notes: Annotation[] }> = []
    for (const a of sorted) {
      if (filter && a.status !== filter) continue
      const last = out[out.length - 1]
      if (last?.chapterId === a.chapterId) last.notes.push(a)
      else out.push({ chapterId: a.chapterId, notes: [a] })
    }
    return out
  }, [annotations, filter, order, activeChapterId])

  const locate = async (a: Annotation): Promise<void> => {
    if (!a.lineId || lineGone(a)) return openChapter(a.chapterId)
    await openChapter(a.chapterId)
    show(a.lineId, { focusId: a.id })
    requestFocusLine(a.lineId)
  }

  return (
    <PanelSection
      id="annotations"
      className="annotations"
      tour="annotation-panel"
      title={t('annotation.heading', { n: annotations.length })}
      actions={
        <select
          className="annotations-filter"
          aria-label={t('annotation.filter')}
          value={filter}
          onChange={(e) => setFilter(e.target.value as AnnotationStatus | '')}
        >
          <option value="">
            {t('annotation.status.all')} ({annotations.length})
          </option>
          {ANNOTATION_STATUSES.map((status) => (
            <option key={status} value={status}>
              {t(`annotation.status.${status}`)} ({counts[status]})
            </option>
          ))}
        </select>
      }
    >
      {annotations.length === 0 && <p className="muted">{t('annotation.empty')}</p>}
      {annotations.length > 0 && groups.length === 0 && (
        <p className="muted">{t('annotation.noneInStatus')}</p>
      )}
      {groups.map((group) => (
        <div key={group.chapterId} className="annotation-group">
          <div className="annotation-group-title">
            <button type="button" onClick={() => void openChapter(group.chapterId)}>
              {titles.get(group.chapterId) ?? t('scene.deleted')}
            </button>
            <span className="muted-inline">{group.notes.length}</span>
          </div>
          {group.notes.map((a) => (
            <AnnotationCard
              key={a.id}
              annotation={a}
              lineGone={lineGone(a)}
              onLocate={() => void locate(a)}
            />
          ))}
        </div>
      ))}
    </PanelSection>
  )
}
