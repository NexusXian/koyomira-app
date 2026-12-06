import { useState } from 'react'
import { ArrowRight, Check, Link2, RotateCcw, Trash2 } from 'lucide-react'
import type { MessageKey } from '../../../shared/messages'
import type { Annotation, ID, ScriptLine, ScriptLineType } from '../../../shared/types'
import { lineQuote, useAnnotations } from '../stores/annotations'
import { useCloud } from '../stores/cloud'
import { useT } from '../stores/settings'
import { reportError } from '../stores/terms'
import { useWorkspace } from '../stores/workspace'
import { CloudAvatar } from './CloudAvatar'
import { ScenePicker } from './ScenePicker'

const TYPE_KEY = {
  dialogue: 'line.dialogue',
  stage: 'line.stage',
  choice: 'line.choice',
  jump: 'line.jump',
  set: 'line.set'
} as const satisfies Record<ScriptLineType, MessageKey>

interface Props {
  annotation: Annotation
  /** Follows the note to its line. Given by the side panel, whose cards are also more compact. */
  onLocate?(): void
  /** Draws the eye, e.g. to the note just followed from the side panel. */
  attention?: boolean
  /** The note's line no longer exists; the side panel then offers another line for the note. */
  lineGone?: boolean
}

export function AnnotationCard({
  annotation,
  onLocate,
  attention,
  lineGone
}: Props): React.JSX.Element {
  const t = useT()
  const characters = useWorkspace((s) => s.characters)
  const update = useAnnotations((s) => s.update)
  const remove = useAnnotations((s) => s.remove)
  const toggleStatus = useAnnotations((s) => s.toggleStatus)
  const user = useCloud((s) => s.status.user)
  const [picking, setPicking] = useState(false)
  const [lines, setLines] = useState<ScriptLine[] | null>(null)

  const done = annotation.status === 'done'
  const compact = Boolean(onLocate)
  // Only other members' notes are signed; own and unattributed notes read as before.
  const author = annotation.createdBy === user?.id ? '' : annotation.createdByName

  // The field is keyed by the version, so it shows the saved text once saving succeeds.
  const commit = (e: React.FocusEvent<HTMLTextAreaElement>): void => {
    const next = e.currentTarget.value.trim()
    if (!next || next === annotation.body) e.currentTarget.value = annotation.body
    else void update(annotation.id, { body: next })
  }

  const pick = async (): Promise<void> => {
    setPicking(true)
    if (lines) return
    try {
      await useWorkspace.getState().flush()
      setLines(await window.api.lines.list(annotation.chapterId))
    } catch (err) {
      reportError(err)
    }
  }
  const attach = (lineId: ID): void => {
    setPicking(false)
    const line = lines?.find((l) => l.id === lineId)
    if (line) void update(annotation.id, { lineId, quote: lineQuote(line) })
  }
  const lineLabel = (line: ScriptLine, index: number): string => {
    const speaker =
      line.type === 'dialogue'
        ? (characters.find((c) => c.id === line.characterId)?.name ??
          (line.narration ? t('speaker.narration') : t('speaker.none')))
        : undefined
    const text = lineQuote(line).slice(0, 40)
    return `${index + 1}. ${speaker ?? t(TYPE_KEY[line.type])}${text ? `「${text}」` : ''}`
  }

  return (
    <article
      className={`annotation ${annotation.status} ${compact ? 'compact' : ''} ${
        attention ? 'attention' : ''
      }`}
    >
      {onLocate && (annotation.quote || annotation.lineId) ? (
        <button
          type="button"
          className="annotation-source"
          title={annotation.lineId ? t('annotation.goTo') : undefined}
          aria-label={t('annotation.goTo')}
          disabled={!annotation.lineId}
          onClick={onLocate}
        >
          <span className="annotation-quote">
            {annotation.quote ? `「${annotation.quote}」` : ''}
          </span>
          {lineGone && <span className="badge annotation-lost">{t('annotation.unanchored')}</span>}
          <ArrowRight />
        </button>
      ) : null}
      {author && (
        <span className="annotation-author">
          <span className="annotation-author-avatar">
            <CloudAvatar name={author} avatar={null} />
          </span>
          <span className="annotation-author-name">{author}</span>
        </span>
      )}
      <textarea
        key={annotation.version}
        className="annotation-body"
        defaultValue={annotation.body}
        rows={3}
        maxLength={5000}
        aria-label={t('annotation.title')}
        onBlur={commit}
        onKeyDown={(e) => e.key === 'Escape' && e.currentTarget.blur()}
      />
      <div className="annotation-foot">
        {!compact && (
          <span className="annotation-label">
            <Link2 />
            {t('annotation.link')}
          </span>
        )}
        <ScenePicker
          value={annotation.linkChapterId}
          onChange={(linkChapterId) => void update(annotation.id, { linkChapterId })}
          emptyLabel={t('annotation.noLink')}
          ariaLabel={t('annotation.link')}
        />
        {lineGone &&
          onLocate &&
          (picking ? (
            <select
              className="annotation-lines"
              aria-label={t('annotation.reattachPrompt')}
              value=""
              onChange={(e) => attach(e.target.value)}
            >
              <option value="">{t('annotation.reattachPrompt')}</option>
              {(lines ?? []).map((line, i) => (
                <option key={line.id} value={line.id}>
                  {lineLabel(line, i)}
                </option>
              ))}
            </select>
          ) : (
            <button type="button" className="ghost" onClick={() => void pick()}>
              {t('annotation.reattach')}
            </button>
          ))}
        <span className="annotation-spacer" />
        <button
          type="button"
          className="ghost annotation-status"
          title={t(done ? 'annotation.reopen' : 'annotation.markDone')}
          aria-label={t(done ? 'annotation.reopen' : 'annotation.markDone')}
          onClick={() => void toggleStatus(annotation.id)}
        >
          {done ? <RotateCcw /> : <Check />}
          {!compact && t(done ? 'annotation.reopen' : 'annotation.markDone')}
        </button>
        <button
          type="button"
          className="icon-btn danger"
          title={t('common.delete')}
          aria-label={t('common.delete')}
          onClick={() => {
            if (window.confirm(t('annotation.confirmDelete'))) void remove(annotation.id)
          }}
        >
          <Trash2 />
        </button>
      </div>
    </article>
  )
}
