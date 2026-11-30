import { ArrowUpRight, CircleAlert, Info, Quote, TriangleAlert } from 'lucide-react'
import type { ID } from '../../../../shared/types'
import { useT } from '../../stores/settings'
import { AI_ANALYSIS_TASKS, CONTEXT_TYPE_ICONS, SEVERITY_KEYS } from '../meta'
import type { AIAnalysisResult as AnalysisResult, AIContextReference } from '../types'

const SEVERITY_ICON = {
  critical: CircleAlert,
  warning: TriangleAlert,
  suggestion: Info
} as const

export function AIAnalysisResult({
  result,
  onOpenReference,
  onOpenCharacter
}: {
  result: AnalysisResult
  onOpenReference(ref: AIContextReference): void
  onOpenCharacter(id: ID): void
}): React.JSX.Element {
  const t = useT()
  const task = AI_ANALYSIS_TASKS.find((item) => item.id === result.taskId)
  const Icon = SEVERITY_ICON[result.severity]
  const openable = result.references.find((ref) => ref.type === 'scene')

  return (
    <article className={`ai-analysis-result ${result.severity}`}>
      <header className="ai-analysis-result-head">
        <span className={`ai-severity ${result.severity}`}>
          <Icon />
          {t(SEVERITY_KEYS[result.severity])}
        </span>
        <div className="ai-analysis-result-title">
          <h3>{result.title}</h3>
          <span className="muted-inline">{task ? t(task.nameKey) : result.type}</span>
        </div>
        {openable && (
          <button type="button" className="ghost" onClick={() => onOpenReference(openable)}>
            {t('ai.analysis.openScene')}
            <ArrowUpRight />
          </button>
        )}
      </header>
      <p className="ai-analysis-result-desc">{result.description}</p>
      {result.quote && (
        <blockquote className="ai-analysis-quote">
          <Quote />
          <span>{result.quote}</span>
        </blockquote>
      )}
      {result.references.length > 0 && (
        <div className="ai-analysis-refs">
          <span className="ai-analysis-label">{t('ai.analysis.references')}</span>
          <div className="ai-analysis-ref-list">
            {result.references.map((ref) => {
              const RefIcon = CONTEXT_TYPE_ICONS[ref.type]
              const interactive =
                ref.type === 'scene' || ref.type === 'chapter' || ref.type === 'character'
              const content = (
                <>
                  <RefIcon />
                  {ref.title}
                </>
              )
              return interactive ? (
                <button
                  key={`${ref.type}:${ref.targetId}`}
                  type="button"
                  className="ai-analysis-ref"
                  onClick={() =>
                    ref.type === 'character' ? onOpenCharacter(ref.targetId) : onOpenReference(ref)
                  }
                >
                  {content}
                </button>
              ) : (
                <span key={`${ref.type}:${ref.targetId}`} className="ai-analysis-ref">
                  {content}
                </span>
              )
            })}
          </div>
        </div>
      )}
      {result.suggestions.length > 0 && (
        <div className="ai-analysis-suggestions">
          <span className="ai-analysis-label">{t('ai.analysis.suggestions')}</span>
          <ul>
            {result.suggestions.map((suggestion, index) => (
              <li key={index}>{suggestion}</li>
            ))}
          </ul>
        </div>
      )}
    </article>
  )
}
