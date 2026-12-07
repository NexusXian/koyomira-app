import { ArrowLeft, Loader2, MessageSquareText, Sparkles } from 'lucide-react'
import { useMemo, useState } from 'react'
import type { ID } from '../../../../shared/types'
import { useT } from '../../stores/settings'
import { useWorkspace } from '../../stores/workspace'
import { AIGenerationPreview } from '../components/AIGenerationPreview'
import { AIToolCard } from '../components/AIToolCard'
import { formatSceneText } from '../format'
import { AI_TOOL_CATEGORIES, findTool } from '../meta'
import { generateToolResults } from '../tasks'
import { useAI } from '../store'
import type {
  AIContextReference,
  AIProjectData,
  AIToolId,
  AIToolOptions,
  AIToolResult
} from '../types'

interface PreviewState {
  title: string
  original: string
  results: AIToolResult[]
  characterId: ID | null
  replaceLineIds: ID[]
  replaceScene: boolean
  initialIndex: number
  initialTab: 'preview' | 'compare'
}

export function AIToolsPage({
  data,
  contextRefs,
  onOpenScene
}: {
  data: AIProjectData
  contextRefs: readonly AIContextReference[]
  onOpenScene(): void
}): React.JSX.Element {
  const t = useT()
  const toolId = useAI((s) => s.currentToolId)
  const setTool = useAI((s) => s.setTool)
  const tool = findTool(toolId)
  const [input, setInput] = useState('')
  const [options, setOptions] = useState<AIToolOptions>({
    count: 2,
    strength: 'standard',
    characterId: null,
    instruction: ''
  })
  const [results, setResults] = useState<AIToolResult[]>([])
  const [original, setOriginal] = useState('')
  const [replaceLineIds, setReplaceLineIds] = useState<ID[]>([])
  const [replaceScene, setReplaceScene] = useState(false)
  /** Lines the input was loaded from; edited text keeps them, so a polished scene still applies in place. */
  const [sourceLineIds, setSourceLineIds] = useState<ID[] | null>(null)
  const [generating, setGenerating] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [preview, setPreview] = useState<PreviewState | null>(null)
  const activeScene = useMemo(
    () => data.scenes.find((scene) => scene.id === data.activeSceneId) ?? null,
    [data.scenes, data.activeSceneId]
  )
  const selectedLines = useMemo(() => {
    const ids = new Set(contextRefs.filter((ref) => ref.type === 'line').map((ref) => ref.targetId))
    return data.activeLines.filter((line) => ids.has(line.id))
  }, [contextRefs, data.activeLines])

  const resetOutput = (): void => {
    setResults([])
    setOriginal('')
    setReplaceLineIds([])
    setReplaceScene(false)
    setSourceLineIds(null)
    setError(null)
    setPreview(null)
  }

  const selectTool = (id: AIToolId | null): void => {
    resetOutput()
    setTool(id)
  }

  const sceneText = (): string =>
    formatSceneText(data.activeLines, data.characters, {
      stage: t('line.stage'),
      narration: t('speaker.narration')
    })

  const selectedLinesText = (): string =>
    formatSceneText(selectedLines, data.characters, {
      stage: t('line.stage'),
      narration: t('speaker.narration')
    })

  const generate = async (): Promise<void> => {
    if (!tool || generating) return
    const selectionText = selectedLinesText().trim()
    const source = input.trim() || selectionText
    if (!source) {
      setError(t('ai.tool.needInput'))
      return
    }
    setGenerating(true)
    setError(null)
    try {
      await useWorkspace.getState().flush()
      const next = await generateToolResults({
        toolId: tool.id,
        input: source,
        options,
        refs: contextRefs
      })
      const canReplace = tool.id !== 'continue' && tool.category !== 'plot'
      const available = new Set(data.activeLines.map((line) => line.id))
      const tracked = (sourceLineIds ?? []).filter((id) => available.has(id))
      const inferred =
        source === selectionText
          ? selectedLines.map((line) => line.id)
          : source === sceneText().trim()
            ? data.activeLines.map((line) => line.id)
            : []
      const targetIds = canReplace ? (tracked.length > 0 ? tracked : inferred) : []
      setResults(next)
      setOriginal(source)
      setReplaceLineIds(targetIds)
      setReplaceScene(
        tool.category !== 'plot' &&
          targetIds.length > 0 &&
          targetIds.length === data.activeLines.length
      )
    } catch (err) {
      setError(err instanceof Error ? err.message : t('ai.tool.error'))
    } finally {
      setGenerating(false)
    }
  }

  const openPreview = (index: number, tab: 'preview' | 'compare'): void => {
    if (!tool) return
    const contextCharacterId = contextRefs.find((ref) => ref.type === 'character')?.targetId
    const characterId =
      tool.category === 'dialogue'
        ? (options.characterId ?? contextCharacterId ?? data.characters[0]?.id ?? null)
        : null
    setPreview({
      title: t(tool.nameKey),
      original,
      results,
      characterId,
      replaceLineIds,
      replaceScene,
      initialIndex: index,
      initialTab: tab
    })
  }

  if (!tool) {
    return (
      <main className="ai-page ai-tools-page">
        <div className="ai-page-inner">
          <p className="ai-page-intro">{t('ai.tools.intro')}</p>
          {AI_TOOL_CATEGORIES.map((category) => (
            <section key={category.id} className="ai-tool-group">
              <h3>{t(category.labelKey)}</h3>
              <div className="ai-tool-grid">
                {category.tools.map((item) => (
                  <AIToolCard key={item.id} tool={item} onSelect={() => selectTool(item.id)} />
                ))}
              </div>
            </section>
          ))}
        </div>
      </main>
    )
  }

  const Icon = tool.icon
  const showCharacter = tool.category === 'dialogue'

  return (
    <main className="ai-page ai-tools-page">
      <div className="ai-page-inner">
        <header className="ai-tool-head">
          <button
            type="button"
            className="ghost"
            onClick={() => selectTool(null)}
            title={t('ai.tool.back')}
          >
            <ArrowLeft />
            {t('ai.tool.back')}
          </button>
          <span className="ai-tool-title-icon">
            <Icon />
          </span>
          <div>
            <h2>{t(tool.nameKey)}</h2>
            <p>{t(tool.descKey)}</p>
          </div>
        </header>

        <div className="ai-tool-workspace">
          <section className="ai-tool-panel">
            <div className="ai-tool-panel-head">
              <h3>{t('ai.tool.source')}</h3>
              <div className="row-actions">
                {selectedLines.length > 0 && (
                  <button
                    type="button"
                    className="ghost"
                    onClick={() => {
                      setInput(selectedLinesText())
                      setSourceLineIds(selectedLines.map((line) => line.id))
                    }}
                  >
                    <MessageSquareText />
                    {t('ai.tool.useSelection')}
                  </button>
                )}
                <button
                  type="button"
                  className="ghost"
                  disabled={!activeScene}
                  title={activeScene ? t('ai.tool.useSceneHint') : t('ai.tool.noScene')}
                  onClick={() => {
                    setInput(sceneText())
                    setSourceLineIds(data.activeLines.map((line) => line.id))
                  }}
                >
                  <Sparkles />
                  {t('ai.tool.useScene')}
                </button>
              </div>
            </div>
            <textarea
              className="ai-tool-textarea"
              value={input}
              rows={9}
              spellCheck={false}
              placeholder={t('ai.tool.sourcePlaceholder')}
              onChange={(event) => setInput(event.target.value)}
            />

            <h3 className="ai-tool-subhead">{t('ai.tool.params')}</h3>
            <div className="ai-tool-fields">
              <div className="ai-tool-field">
                <span>{t('ai.tool.candidates')}</span>
                <div className="segmented">
                  {[1, 2, 3].map((count) => (
                    <button
                      key={count}
                      type="button"
                      className={options.count === count ? 'selected' : ''}
                      onClick={() => setOptions((current) => ({ ...current, count }))}
                    >
                      {count}
                    </button>
                  ))}
                </div>
              </div>
              <div className="ai-tool-field">
                <span>{t('ai.tool.strength')}</span>
                <div className="segmented">
                  {(['light', 'standard', 'strong'] as const).map((strength) => (
                    <button
                      key={strength}
                      type="button"
                      className={options.strength === strength ? 'selected' : ''}
                      onClick={() => setOptions((current) => ({ ...current, strength }))}
                    >
                      {t(`ai.tool.strength.${strength}`)}
                    </button>
                  ))}
                </div>
              </div>
              {showCharacter && (
                <label className="ai-tool-field">
                  <span>{t('ai.tool.character')}</span>
                  <select
                    value={options.characterId ?? ''}
                    onChange={(event) =>
                      setOptions((current) => ({
                        ...current,
                        characterId: event.target.value || null
                      }))
                    }
                  >
                    <option value="">{t('ai.tool.characterNone')}</option>
                    {data.characters.map((character) => (
                      <option key={character.id} value={character.id}>
                        {character.name}
                      </option>
                    ))}
                  </select>
                </label>
              )}
              <label className="ai-tool-field">
                <span>{t('ai.tool.instruction')}</span>
                <input
                  value={options.instruction}
                  placeholder={t('ai.tool.instructionPlaceholder')}
                  maxLength={300}
                  onChange={(event) =>
                    setOptions((current) => ({ ...current, instruction: event.target.value }))
                  }
                />
              </label>
            </div>
            <p className="form-hint">{t('ai.tool.contextHint')}</p>
            {error && (
              <div className="ai-inline-error" role="alert">
                {error}
              </div>
            )}
            <button
              type="button"
              className="primary ai-generate"
              disabled={generating || !input.trim()}
              onClick={() => void generate()}
            >
              {generating ? <Loader2 className="spin" /> : <Sparkles />}
              {t(generating ? 'ai.tool.generating' : 'ai.tool.generate')}
            </button>
          </section>

          <section className="ai-tool-panel ai-tool-results">
            <div className="ai-tool-panel-head">
              <h3>{t('ai.tool.results')}</h3>
              {results.length > 0 && (
                <button
                  type="button"
                  className="ghost"
                  disabled={generating}
                  onClick={() => void generate()}
                >
                  {t('ai.tool.regenerate')}
                </button>
              )}
            </div>
            {generating && results.length === 0 && (
              <p className="muted">{t('ai.tool.generating')}</p>
            )}
            {!generating && results.length === 0 && (
              <div className="ai-empty-block">
                <Sparkles />
                <p>{t('ai.tool.resultsEmpty')}</p>
                <small>{t('ai.tool.contextHint')}</small>
              </div>
            )}
            <div className="ai-result-list">
              {results.map((result, index) => (
                <article key={result.id} className="ai-result-card">
                  <header>
                    <span className="badge">{t('ai.tool.candidate', { n: index + 1 })}</span>
                    <div className="row-actions always">
                      <button
                        type="button"
                        className="ghost"
                        onClick={() => openPreview(index, 'preview')}
                      >
                        {t('ai.tool.preview')}
                      </button>
                      <button
                        type="button"
                        className="ghost"
                        onClick={() => openPreview(index, 'compare')}
                      >
                        {t('ai.tool.compare')}
                      </button>
                    </div>
                  </header>
                  <p>{result.content}</p>
                </article>
              ))}
            </div>
          </section>
        </div>
      </div>

      {preview && (
        <AIGenerationPreview
          title={preview.title}
          original={preview.original}
          results={preview.results}
          initialIndex={preview.initialIndex}
          initialTab={preview.initialTab}
          sceneTitle={activeScene?.title ?? null}
          characters={data.characters}
          characterId={preview.characterId}
          replaceLineIds={preview.replaceLineIds}
          replaceScene={preview.replaceScene}
          allowInsert={tool.category !== 'plot'}
          onClose={() => setPreview(null)}
          onInserted={onOpenScene}
        />
      )}
    </main>
  )
}
