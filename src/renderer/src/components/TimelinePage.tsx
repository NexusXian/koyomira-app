import { Fragment, useEffect, useMemo } from 'react'
import { X } from 'lucide-react'
import type { ID, PlotThread } from '../../../shared/types'
import { useT } from '../stores/settings'
import { useThreads } from '../stores/threads'
import { useWorkspace } from '../stores/workspace'
import { scenesInOrder } from '../utils/branching'

interface Span {
  thread: PlotThread
  /** Positions in the scene list of the first and the last scene the thread touches. */
  start: number
  end: number
}

/** Scenes in story order with each thread stretched over the scenes it spans. */
export function TimelinePage({
  onClose,
  onOpenScene
}: {
  onClose(): void
  onOpenScene(): void
}): React.JSX.Element {
  const t = useT()
  const projectId = useWorkspace((s) => s.activeProjectId)
  const chapters = useWorkspace((s) => s.chapters)
  const openChapter = useWorkspace((s) => s.openChapter)
  const threads = useThreads((s) => s.threads)
  const load = useThreads((s) => s.load)

  useEffect(() => {
    if (projectId) void load(projectId)
  }, [projectId, load])

  const scenes = useMemo(() => scenesInOrder(chapters), [chapters])
  const position = useMemo(() => new Map(scenes.map((s, i) => [s.id, i] as const)), [scenes])
  const spans = useMemo(
    () =>
      threads
        .map((thread) => {
          const at = thread.links
            .map((l) => position.get(l.chapterId))
            .filter((i): i is number => i !== undefined)
          return at.length ? { thread, start: Math.min(...at), end: Math.max(...at) } : null
        })
        .filter((s): s is Span => s !== null),
    [threads, position]
  )

  const open = async (id: ID): Promise<void> => {
    await openChapter(id)
    onOpenScene()
  }

  return (
    <main className="editor timeline-page" data-tour="timeline-page">
      <div className="editor-head">
        <h2>{t('timeline.title')}</h2>
        <span className="flow-stats">
          {t('timeline.stats', { scenes: scenes.length, threads: spans.length })}
        </span>
        <button className="ghost" onClick={onClose}>
          <X />
          {t('common.close')}
        </button>
      </div>
      {scenes.length === 0 ? (
        <p className="muted">{t('flow.empty')}</p>
      ) : (
        <div className="timeline-scroll">
          <div
            className="timeline"
            style={{ gridTemplateColumns: `180px repeat(${scenes.length}, minmax(84px, 1fr))` }}
          >
            <div className="timeline-corner">{t('timeline.scenes')}</div>
            {scenes.map((s, i) => (
              <button
                key={s.id}
                type="button"
                className="timeline-scene"
                style={{ gridColumn: i + 2, gridRow: 1 }}
                title={s.storyTime || t('timeline.noTime')}
                onClick={() => void open(s.id)}
              >
                <span className="timeline-time">{s.storyTime || '·'}</span>
                <span className="timeline-title">{s.title}</span>
              </button>
            ))}
            {spans.length === 0 && (
              <p className="muted timeline-empty">{t('timeline.noThreads')}</p>
            )}
            {spans.map(({ thread, start, end }, row) => (
              <Fragment key={thread.id}>
                <div className="timeline-label" style={{ gridColumn: 1, gridRow: row + 2 }}>
                  <span className={`thread-dot ${thread.status}`} />
                  {thread.title}
                </div>
                <div
                  key={thread.id}
                  className={`timeline-span ${thread.status}`}
                  style={{ gridColumn: `${start + 2} / ${end + 3}`, gridRow: row + 2 }}
                  title={t(`thread.status.${thread.status}`)}
                >
                  <span className="timeline-pin first" />
                  {thread.resolvedChapterId && <span className="timeline-pin last" />}
                  <span className="timeline-span-text">
                    {thread.firstChapterId ? scenes[start]?.storyTime : ''}
                    {thread.resolvedChapterId ? ` → ${scenes[end]?.storyTime}` : ''}
                  </span>
                </div>
              </Fragment>
            ))}
          </div>
        </div>
      )}
      <p className="form-hint timeline-hint">{t('timeline.hint')}</p>
    </main>
  )
}
