import { Columns3, FileCode, FileText, Network, Sparkles, X, type LucideIcon } from 'lucide-react'
import { useEffect, useState } from 'react'
import type { MessageKey } from '../../../shared/messages'
import { askAI, askTarget, type AskTarget } from '../ai/assistant'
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

const VIEW_ICON: Record<OutlineView, LucideIcon> = {
  rich: FileText,
  markdown: FileCode,
  mindmap: Network,
  board: Columns3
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
  // What the active view has selected; the header button quotes it into the AI chat.
  const [selection, setSelection] = useState<AskTarget | null>(null)

  useEffect(() => {
    if (project) void load(project.id)
  }, [project, load])

  // Each view parses the Markdown itself; saving on exit keeps the next view in sync on disk too.
  useEffect(() => () => void useOutline.getState().flush(), [])

  const ready = project && outline.projectId === project.id && !outline.loading
  const switchView = (view: OutlineView): void => {
    void flush()
    setSelection(null)
    setView(view)
  }
  const askLabel = selection ? t('outline.askAISelection') : t('outline.askAI')
  // A moving caret reports the same selection many times; only a change re-renders the page.
  const reportSelection = (next: AskTarget | null): void => {
    setSelection((prev) => (prev?.text === next?.text && prev?.label === next?.label ? prev : next))
  }

  return (
    <main className="editor outline-page" data-tour="outline-page">
      <div className="editor-head">
        <h2>
          {t('outline.title')}
          {project && <span className="outline-project"> · {project.title}</span>}
        </h2>
        <div className="segmented" role="radiogroup" aria-label={t('outline.views')}>
          {OUTLINE_VIEWS.map((view) => {
            const Icon = VIEW_ICON[view]
            return (
              <button
                key={view}
                role="radio"
                aria-checked={outline.view === view}
                className={outline.view === view ? 'selected' : ''}
                onClick={() => switchView(view)}
              >
                <Icon />
                {t(VIEW_KEY[view])}
              </button>
            )
          })}
        </div>
        <span className={`save-status ${outline.status}`}>{t(STATUS_KEY[outline.status])}</span>
        <button className="ghost" onClick={() => askAI(selection)}>
          <Sparkles />
          {askLabel}
        </button>
        <button className="ghost" onClick={onClose}>
          <X />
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
            <RichEditor
              value={outline.content}
              revision={outline.revision}
              onChange={setContent}
              onAskTarget={reportSelection}
            />
          )}
          {outline.view === 'markdown' && (
            <textarea
              className="outline-markdown"
              value={outline.content}
              spellCheck={false}
              placeholder={t('outline.markdownPlaceholder')}
              onChange={(e) => setContent(e.target.value)}
              onSelect={(e) => {
                const { selectionStart, selectionEnd, value } = e.currentTarget
                reportSelection(
                  selectionStart === selectionEnd
                    ? null
                    : askTarget(value.slice(selectionStart, selectionEnd))
                )
              }}
            />
          )}
          {outline.view === 'mindmap' && (
            <MindMap
              key={outline.projectId}
              value={outline.content}
              revision={outline.revision}
              projectTitle={project.title}
              onChange={setContent}
              onAskTarget={reportSelection}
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
