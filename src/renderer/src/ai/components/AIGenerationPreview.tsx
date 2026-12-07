import { ArrowRightToLine, Check, Copy, GitCompare, Save, X } from 'lucide-react'
import { useState } from 'react'
import { createPortal } from 'react-dom'
import type { Character, ID } from '../../../../shared/types'
import { useT } from '../../stores/settings'
import { copyText } from '../clipboard'
import { diffRows } from '../diff'
import { insertGeneratedText, replaceGeneratedText } from '../insert'
import { useAI } from '../store'
import type { AIToolResult } from '../types'

export function AIGenerationPreview({
  title,
  original,
  results,
  sceneTitle,
  characters,
  characterId = null,
  replaceLineIds,
  replaceScene = false,
  allowInsert = true,
  initialIndex = 0,
  initialTab = 'preview',
  onClose,
  onInserted
}: {
  title: string
  original: string
  results: readonly AIToolResult[]
  sceneTitle: string | null
  characters: readonly Character[]
  characterId?: ID | null
  replaceLineIds?: readonly ID[]
  /** True when every line of the scene is replaced, so the confirmation names the scene. */
  replaceScene?: boolean
  allowInsert?: boolean
  initialIndex?: number
  initialTab?: 'preview' | 'compare'
  onClose(): void
  onInserted?(): void
}): React.JSX.Element {
  const t = useT()
  const saveDraft = useAI((s) => s.saveDraft)
  const [index, setIndex] = useState(initialIndex)
  const [tab, setTab] = useState<'preview' | 'compare'>(initialTab)
  const [copied, setCopied] = useState(false)
  const [saved, setSaved] = useState(false)
  const [inserted, setInserted] = useState(false)
  const result = results[index]
  const replacing = (replaceLineIds?.length ?? 0) > 0
  const actionLabel = replacing
    ? replaceScene
      ? t(inserted ? 'ai.preview.replaceSceneDone' : 'ai.preview.replaceScene')
      : t(inserted ? 'ai.preview.replaceDone' : 'ai.preview.replace')
    : t(inserted ? 'ai.preview.insertDone' : 'ai.preview.insert')

  if (!result) return <></>

  const copy = async (): Promise<void> => {
    if (!(await copyText(result.content))) return
    setCopied(true)
    window.setTimeout(() => setCopied(false), 1500)
  }

  const save = (): void => {
    saveDraft(t('ai.preview.draftTitle', { name: title, n: index + 1 }), result.content, title)
    setSaved(true)
    window.setTimeout(() => setSaved(false), 1500)
  }

  const apply = (): void => {
    if (!sceneTitle || !allowInsert) return
    if (
      replacing
        ? !window.confirm(
            t(replaceScene ? 'ai.preview.replaceSceneConfirm' : 'ai.preview.replaceConfirm', {
              scene: sceneTitle,
              n: replaceLineIds?.length ?? 0
            })
          )
        : !window.confirm(t('ai.preview.insertConfirm', { scene: sceneTitle }))
    ) {
      return
    }
    const options = {
      characters,
      characterId,
      stageLabels: [t('line.stage')],
      narrationLabels: [t('speaker.narration')]
    }
    const applied = replacing
      ? replaceGeneratedText(result.content, replaceLineIds ?? [], options)
      : insertGeneratedText(result.content, options)
    if (applied) {
      setInserted(true)
      onInserted?.()
    }
  }

  const diff = diffRows(original, result.content)

  return createPortal(
    <div className="modal-backdrop ai-preview-backdrop" onMouseDown={onClose}>
      <div
        className="modal ai-preview-modal"
        onMouseDown={(event) => event.stopPropagation()}
        role="dialog"
        aria-modal="true"
        aria-label={t('ai.preview.title')}
      >
        <header className="ai-preview-head">
          <div>
            <h3>{t('ai.preview.title')}</h3>
            <p>{title}</p>
          </div>
          <button
            type="button"
            className="icon-btn"
            title={t('common.close')}
            aria-label={t('common.close')}
            onClick={onClose}
          >
            <X />
          </button>
        </header>

        {results.length > 1 && (
          <div className="segmented ai-preview-candidates">
            {results.map((item, itemIndex) => (
              <button
                key={item.id}
                type="button"
                className={itemIndex === index ? 'selected' : ''}
                onClick={() => setIndex(itemIndex)}
              >
                {t('ai.tool.candidate', { n: itemIndex + 1 })}
              </button>
            ))}
          </div>
        )}

        <div className="segmented ai-preview-tabs">
          <button
            type="button"
            className={tab === 'preview' ? 'selected' : ''}
            onClick={() => setTab('preview')}
          >
            {t('ai.preview.preview')}
          </button>
          <button
            type="button"
            className={tab === 'compare' ? 'selected' : ''}
            onClick={() => setTab('compare')}
          >
            <GitCompare />
            {t('ai.preview.compare')}
          </button>
        </div>

        <div className="ai-preview-body">
          {tab === 'preview' ? (
            <div className="ai-preview-text">{result.content}</div>
          ) : original.trim() ? (
            <div className="ai-preview-diff">
              <div className="ai-preview-diff-head">
                <span>{t('ai.preview.original')}</span>
                <span>{t('ai.preview.generated')}</span>
              </div>
              <div className="ai-preview-diff-body">
                {diff.map((row, lineIndex) => (
                  <div key={lineIndex} className="ai-diff-row">
                    <div className={`ai-diff-cell ${row.left.kind}`}>
                      <span className="ai-diff-line-no">{row.left.number ?? ''}</span>
                      <span className="ai-diff-text">{row.left.text}</span>
                    </div>
                    <div className={`ai-diff-cell ${row.right.kind}`}>
                      <span className="ai-diff-line-no">{row.right.number ?? ''}</span>
                      <span className="ai-diff-text">{row.right.text}</span>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          ) : (
            <p className="muted">{t('ai.preview.noOriginal')}</p>
          )}
        </div>

        <div className="ai-preview-actions">
          <button type="button" className="ghost" onClick={() => void copy()}>
            {copied ? <Check /> : <Copy />}
            {t(copied ? 'ai.preview.copied' : 'ai.preview.copy')}
          </button>
          <button type="button" className="ghost" onClick={save}>
            {saved ? <Check /> : <Save />}
            {t(saved ? 'ai.preview.saved' : 'ai.preview.saveDraft')}
          </button>
          {allowInsert && (
            <button
              type="button"
              className="ghost"
              disabled={!sceneTitle}
              title={sceneTitle ? undefined : t('ai.preview.insertUnavailable')}
              onClick={apply}
            >
              {inserted ? <Check /> : <ArrowRightToLine />}
              {actionLabel}
            </button>
          )}
          <button type="button" className="primary" onClick={onClose}>
            {t('common.close')}
          </button>
        </div>
      </div>
    </div>,
    document.body
  )
}
