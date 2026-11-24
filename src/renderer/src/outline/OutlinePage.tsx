import { useEffect } from 'react'
import type { MessageKey } from '../../../shared/messages'
import { OUTLINE_VIEWS, useOutline, type OutlineView } from '../stores/outline'
import { useT } from '../stores/settings'
import { useWorkspace, type SaveStatus } from '../stores/workspace'
import { Board } from './Board'
import { MindMap } from './MindMap'
import { RichEditor } from './RichEditor'

const STATUS_KEY: Record<SaveStatus, MessageKey> = {
  saved: 'editor.saved',
  pending: 'editor.pending',
  saving: 'editor.saving',
  error: 'editor.error'
}

const VIEW_KEY: Record<OutlineView, MessageKey> = {
  rich: 'outline.view.rich',
  markdown: 'outline.view.markdown',
  mindmap: 'outline.view.mindmap',
  board: 'outline.view.board'
}

export function OutlinePage({ onClose }: { onClose(): void }): React.JSX.Element {
  const t = useT()
  const project = useWorkspace((s) => s.projects.find((p) => p.id === s.activeProjectId))
  const outline = useOutline()
  const { load, setContent, flush, setView } = outline

  useEffect(() => {
    if (project) void load(project.id)
  }, [project, load])

  // Each view parses the Markdown itself; saving on exit keeps the next view in sync on disk too.
  useEffect(() => () => void useOutline.getState().flush(), [])

  const ready = project && outline.projectId === project.id && !outline.loading
  const switchView = (view: OutlineView): void => {
    void flush()
    setView(view)
  }

  return (
    <main className="editor outline-page">
      <div className="editor-head">
        <h2>
          {t('outline.title')}
          {project && <span className="outline-project"> · {project.title}</span>}
        </h2>
        <div className="segmented" role="radiogroup" aria-label={t('outline.views')}>
          {OUTLINE_VIEWS.map((view) => (
            <button
              key={view}
              role="radio"
              aria-checked={outline.view === view}
              className={outline.view === view ? 'selected' : ''}
              onClick={() => switchView(view)}
            >
              {t(VIEW_KEY[view])}
            </button>
          ))}
        </div>
        <span className={`save-status ${outline.status}`}>{t(STATUS_KEY[outline.status])}</span>
        <button className="ghost" onClick={onClose}>
          {t('common.close')}
        </button>
      </div>
      {outline.error && (
        <div className="error-bar" role="alert">
          {outline.error}
        </div>
      )}
      {ready && (
        <div className={`outline-body ${outline.view}`}>
          {outline.view === 'rich' && (
            <RichEditor value={outline.content} revision={outline.revision} onChange={setContent} />
          )}
          {outline.view === 'markdown' && (
            <textarea
              className="outline-markdown"
              value={outline.content}
              spellCheck={false}
              placeholder={t('outline.markdownPlaceholder')}
              onChange={(e) => setContent(e.target.value)}
            />
          )}
          {outline.view === 'mindmap' && (
            <MindMap
              key={outline.projectId}
              value={outline.content}
              revision={outline.revision}
              projectTitle={project.title}
              onChange={setContent}
            />
          )}
          {outline.view === 'board' && (
            <Board value={outline.content} projectTitle={project.title} onChange={setContent} />
          )}
        </div>
      )}
    </main>
  )
}
