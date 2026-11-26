import { useState } from 'react'
import { BookOpen, ChevronDown, ChevronRight, Link2, Plus, Unlink } from 'lucide-react'
import type { Chapter, ChapterPatch, ChapterStatus } from '../../../shared/types'
import { CHAPTER_STATUSES } from '../../../shared/types'
import { useNav } from '../stores/nav'
import { useT } from '../stores/settings'
import { useThreads } from '../stores/threads'
import { useWorkspace } from '../stores/workspace'
import { MenuButton } from './Menu'

const MAX_NUMBER = 1_000_000

/** Summary, purpose, notes and progress of the open scene; none of it is part of the script. */
export function SceneNotes({
  chapter,
  words
}: {
  chapter: Chapter
  words: number
}): React.JSX.Element {
  const t = useT()
  const updateChapter = useWorkspace((s) => s.updateChapter)
  const threads = useThreads((s) => s.threads)
  const linkScene = useThreads((s) => s.linkScene)
  const unlinkScene = useThreads((s) => s.unlinkScene)
  const setPage = useNav((s) => s.setPage)
  const [open, setOpen] = useState(Boolean(chapter.summary || chapter.notes || chapter.purpose))
  const [summary, setSummary] = useState(chapter.summary ?? '')
  const [purpose, setPurpose] = useState(chapter.purpose)
  const [notes, setNotes] = useState(chapter.notes)
  const [storyTime, setStoryTime] = useState(chapter.storyTime)
  const [target, setTarget] = useState(chapter.targetWords?.toString() ?? '')

  const save = (patch: ChapterPatch): void => void updateChapter(chapter.id, patch)
  const commitText =
    (field: 'summary' | 'purpose' | 'notes' | 'storyTime', value: string) => (): void => {
      const current = field === 'summary' ? (chapter.summary ?? '') : chapter[field]
      if (value.trim() !== current) save({ [field]: value.trim() } as ChapterPatch)
    }
  const commitTarget = (): void => {
    const n = Math.min(MAX_NUMBER, Math.max(0, Math.floor(Number(target))))
    const next = target.trim() === '' || !Number.isFinite(n) ? null : n
    setTarget(next === null ? '' : String(next))
    if (next !== chapter.targetWords) save({ targetWords: next })
  }

  const linked = threads.filter((th) => th.links.some((l) => l.chapterId === chapter.id))
  const unlinked = threads.filter((th) => !th.links.some((l) => l.chapterId === chapter.id))
  const progress = chapter.targetWords
    ? Math.min(100, Math.round((words / chapter.targetWords) * 100))
    : null

  return (
    <section className={`scene-notes ${open ? 'open' : ''}`}>
      <button
        type="button"
        className="scene-notes-toggle"
        aria-expanded={open}
        onClick={() => setOpen((o) => !o)}
      >
        {open ? <ChevronDown /> : <ChevronRight />}
        <BookOpen />
        {t('notes.heading')}
        {chapter.summary && <span className="scene-notes-brief">{chapter.summary}</span>}
        <span className={`status-dot ${chapter.status}`} title={t(`status.${chapter.status}`)} />
      </button>
      {open && (
        <div className="scene-notes-body">
          <div className="scene-notes-row">
            <label>
              {t('notes.status')}
              <select
                value={chapter.status}
                onChange={(e) => save({ status: e.target.value as ChapterStatus })}
              >
                {CHAPTER_STATUSES.map((s) => (
                  <option key={s} value={s}>
                    {t(`status.${s}`)}
                  </option>
                ))}
              </select>
            </label>
            <label>
              {t('notes.targetWords')}
              <input
                value={target}
                inputMode="numeric"
                placeholder="—"
                onChange={(e) => setTarget(e.target.value)}
                onBlur={commitTarget}
                onKeyDown={(e) => e.key === 'Enter' && e.currentTarget.blur()}
              />
            </label>
            {progress !== null && (
              <span className="scene-progress" aria-label={t('notes.progress', { n: progress })}>
                <span className="scene-progress-bar">
                  <span style={{ width: `${progress}%` }} />
                </span>
                {progress}%
              </span>
            )}
            <label>
              {t('notes.storyTime')}
              <input
                value={storyTime}
                maxLength={200}
                placeholder={t('notes.storyTimePlaceholder')}
                onChange={(e) => setStoryTime(e.target.value)}
                onBlur={commitText('storyTime', storyTime)}
                onKeyDown={(e) => e.key === 'Enter' && e.currentTarget.blur()}
              />
            </label>
          </div>
          <label>
            {t('notes.summary')}
            <textarea
              rows={2}
              value={summary}
              maxLength={5000}
              placeholder={t('notes.summaryPlaceholder')}
              onChange={(e) => setSummary(e.target.value)}
              onBlur={commitText('summary', summary)}
            />
          </label>
          <label>
            {t('notes.purpose')}
            <input
              value={purpose}
              maxLength={5000}
              placeholder={t('notes.purposePlaceholder')}
              onChange={(e) => setPurpose(e.target.value)}
              onBlur={commitText('purpose', purpose)}
            />
          </label>
          <label>
            {t('notes.notes')}
            <textarea
              rows={3}
              value={notes}
              maxLength={5000}
              placeholder={t('notes.notesPlaceholder')}
              onChange={(e) => setNotes(e.target.value)}
              onBlur={commitText('notes', notes)}
            />
          </label>
          <div className="scene-notes-threads">
            <span className="scene-notes-threads-label">{t('notes.threads')}</span>
            {linked.length === 0 && <span className="muted-inline">{t('notes.noThreads')}</span>}
            {linked.map((th) => {
              const related = th.links.find(
                (l) => l.chapterId === chapter.id && l.relation === 'related'
              )
              return (
                <span key={th.id} className={`thread-chip ${th.status}`}>
                  <button type="button" onClick={() => setPage('threads')} title={th.title}>
                    <Link2 />
                    {th.title}
                  </button>
                  {related && (
                    <button
                      type="button"
                      className="icon-btn danger"
                      aria-label={t('notes.unlinkThread')}
                      title={t('notes.unlinkThread')}
                      onClick={() => void unlinkScene(related.id)}
                    >
                      <Unlink />
                    </button>
                  )}
                </span>
              )
            })}
            {unlinked.length > 0 && (
              <MenuButton
                className="ghost"
                title={t('notes.linkThread')}
                items={unlinked.map((th) => ({
                  key: th.id,
                  label: th.title,
                  onSelect: () => linkScene(th.id, chapter.id)
                }))}
              >
                <Plus />
                {t('notes.linkThread')}
              </MenuButton>
            )}
          </div>
        </div>
      )}
    </section>
  )
}
