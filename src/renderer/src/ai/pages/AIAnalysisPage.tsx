import { Loader2, RefreshCw, Sparkles, Trash2 } from 'lucide-react'
import type { ScriptLine } from '../../../../shared/types'
import { useT } from '../../stores/settings'
import { useWorkspace } from '../../stores/workspace'
import { AIAnalysisResult } from '../components/AIAnalysisResult'
import { AI_ANALYSIS_TASKS } from '../meta'
import { useAI } from '../store'
import type { AIContextReference, AIProjectData } from '../types'

async function loadProjectLines(projectId: string): Promise<ScriptLine[]> {
  try {
    await useWorkspace.getState().flush()
    return await window.api.lines.listProject(projectId)
  } catch {
    return []
  }
}

export function AIAnalysisPage({
  data,
  onOpenScene,
  onOpenCharacter
}: {
  data: AIProjectData
  onOpenScene(): void
  onOpenCharacter(id: string): void
}): React.JSX.Element {
  const t = useT()
  const task = useAI((s) => s.analysisTask)
  const results = useAI((s) => s.analysisResults)
  const status = useAI((s) => s.analysisStatus)
  const error = useAI((s) => s.analysisError)
  const runAnalysis = useAI((s) => s.runAnalysis)
  const clearAnalysis = useAI((s) => s.clearAnalysis)
  const running = status === 'running'

  const run = async (taskId = task): Promise<void> => {
    if (!taskId || running || !data.project) return
    runAnalysis(taskId, data, await loadProjectLines(data.project.id))
  }

  const openReference = async (ref: AIContextReference): Promise<void> => {
    const chapter = data.chapters.find((item) => item.id === ref.targetId)
    if (!chapter) return
    const scene =
      chapter.kind === 'scene'
        ? chapter
        : data.scenes.find((candidate) => {
            let parentId = candidate.parentId
            let depth = 0
            while (parentId && depth < 50) {
              if (parentId === chapter.id) return true
              parentId = data.chapters.find((item) => item.id === parentId)?.parentId ?? null
              depth++
            }
            return false
          })
    if (!scene) return
    await useWorkspace.getState().openChapter(scene.id)
    onOpenScene()
  }

  return (
    <main className="ai-page ai-analysis-page">
      <div className="ai-page-inner">
        <p className="ai-page-intro">{t('ai.analysis.intro')}</p>

        <div className="ai-analysis-task-grid">
          {AI_ANALYSIS_TASKS.map((item) => {
            const Icon = item.icon
            const active = task === item.id
            return (
              <button
                key={item.id}
                type="button"
                className={`ai-analysis-task ${active ? 'active' : ''}`}
                disabled={running}
                onClick={() => void run(item.id)}
              >
                <span className="ai-analysis-task-icon">
                  <Icon />
                </span>
                <span className="ai-analysis-task-copy">
                  <strong>{t(item.nameKey)}</strong>
                  <small>{t(item.descKey)}</small>
                </span>
                {running && active ? <Loader2 className="spin" /> : <Sparkles />}
              </button>
            )
          })}
        </div>

        <section className="ai-analysis-panel">
          <header className="ai-analysis-panel-head">
            <div>
              <h2>{t('ai.analysis.results')}</h2>
              <span className="muted-inline">
                {results.length > 0
                  ? t('ai.analysis.count', { n: results.length })
                  : t('ai.analysis.empty')}
              </span>
            </div>
            {results.length > 0 && (
              <div className="row-actions always">
                <button
                  type="button"
                  className="ghost"
                  disabled={running || !task}
                  onClick={() => void run()}
                >
                  <RefreshCw />
                  {t('ai.analysis.rerun')}
                </button>
                <button type="button" className="ghost" onClick={clearAnalysis}>
                  <Trash2 />
                  {t('ai.analysis.clear')}
                </button>
              </div>
            )}
          </header>

          {running && (
            <div className="ai-analysis-running">
              <Loader2 className="spin" />
              <span>{t('ai.analysis.running')}</span>
            </div>
          )}

          {!running && error && (
            <div className="ai-inline-error" role="alert">
              {t('ai.analysis.error')}
              {task && (
                <button type="button" onClick={() => void run(task)}>
                  <RefreshCw />
                  {t('ai.common.retry')}
                </button>
              )}
            </div>
          )}

          {!running && !error && results.length === 0 && (
            <div className="ai-empty-block ai-analysis-empty">
              <Sparkles />
              <p>{t('ai.analysis.empty')}</p>
              <small>{t('ai.analysis.emptyHint')}</small>
            </div>
          )}

          {!running && results.length > 0 && (
            <div className="ai-analysis-results">
              {results.map((result) => (
                <AIAnalysisResult
                  key={result.id}
                  result={result}
                  onOpenReference={(ref) => void openReference(ref)}
                  onOpenCharacter={onOpenCharacter}
                />
              ))}
            </div>
          )}
        </section>
      </div>
    </main>
  )
}
