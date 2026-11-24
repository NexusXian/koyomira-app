import type { ScriptLineDraft, ScriptLineType } from '../../../shared/types'
import { countWords } from '../../../shared/wordCount'
import type { MessageKey } from '../../../shared/messages'
import { useT } from '../stores/settings'
import { useWorkspace, type SaveStatus } from '../stores/workspace'
import { SpeakerPicker } from './SpeakerPicker'

const STATUS_KEY: Record<SaveStatus, MessageKey> = {
  saved: 'editor.saved',
  pending: 'editor.pending',
  saving: 'editor.saving',
  error: 'editor.error'
}

const TYPE_KEY: Record<ScriptLineType, MessageKey> = {
  dialogue: 'line.dialogue',
  stage: 'line.stage',
  choice: 'line.choice',
  jump: 'line.jump'
}

export function ScriptEditor(): React.JSX.Element {
  const t = useT()
  const chapter = useWorkspace((s) => s.chapters.find((c) => c.id === s.activeChapterId))
  const lines = useWorkspace((s) => s.lines)
  const characters = useWorkspace((s) => s.characters)
  const setLines = useWorkspace((s) => s.setLines)
  const saveStatus = useWorkspace((s) => s.saveStatus)
  const flush = useWorkspace((s) => s.flush)

  if (!chapter) return <main className="editor empty">{t('editor.empty')}</main>

  const update = (index: number, patch: Partial<ScriptLineDraft>): void => {
    setLines(lines.map((l, i) => (i === index ? { ...l, ...patch } : l)))
  }
  const insertAfter = (index: number, type: 'dialogue' | 'stage'): void => {
    const next = [...lines]
    next.splice(index + 1, 0, { id: crypto.randomUUID(), type, content: '' })
    setLines(next)
  }
  const remove = (index: number): void => setLines(lines.filter((_, i) => i !== index))

  return (
    <main className="editor">
      <div className="editor-head">
        <h2>{chapter.title}</h2>
        <span className={`save-status ${saveStatus}`}>{t(STATUS_KEY[saveStatus])}</span>
        <span>{t('common.words', { n: countWords(lines) })}</span>
        <button className="ghost" onClick={() => void flush()} disabled={saveStatus === 'saved'}>
          {t('editor.saveNow')}
        </button>
      </div>

      <ol className="lines">
        {lines.map((line, i) => {
          const speaker = characters.find((c) => c.id === line.characterId)
          const monologue = line.type === 'dialogue' && Boolean(speaker && line.monologue)
          return (
            <li
              key={line.id}
              className={`line ${line.type} ${monologue ? 'monologue' : ''}`}
              style={
                speaker ? ({ '--char-color': speaker.color } as React.CSSProperties) : undefined
              }
            >
              {line.type === 'dialogue' ? (
                <SpeakerPicker
                  characters={characters}
                  value={line.characterId}
                  monologue={Boolean(line.monologue)}
                  onChange={(characterId, isMonologue) =>
                    update(i, { characterId, monologue: isMonologue })
                  }
                />
              ) : (
                <span className="line-type">{t(TYPE_KEY[line.type])}</span>
              )}
              <textarea
                rows={1}
                value={line.content}
                placeholder={t(
                  line.type === 'stage'
                    ? 'line.stagePlaceholder'
                    : monologue
                      ? 'line.monologuePlaceholder'
                      : 'line.dialoguePlaceholder'
                )}
                onChange={(e) => update(i, { content: e.target.value })}
              />
              <span className="row-actions">
                <button
                  className="icon-btn"
                  onClick={() => insertAfter(i, 'dialogue')}
                  title={t('line.insertDialogue')}
                >
                  {t('line.addDialogue')}
                </button>
                <button
                  className="icon-btn"
                  onClick={() => insertAfter(i, 'stage')}
                  title={t('line.insertStage')}
                >
                  {t('line.addStage')}
                </button>
                <button
                  className="icon-btn danger"
                  onClick={() => remove(i)}
                  title={t('line.delete')}
                >
                  ✕
                </button>
              </span>
            </li>
          )
        })}
      </ol>

      <div className="row-actions always add-line">
        <button className="ghost" onClick={() => insertAfter(lines.length - 1, 'dialogue')}>
          {t('line.addDialogue')}
        </button>
        <button className="ghost" onClick={() => insertAfter(lines.length - 1, 'stage')}>
          {t('line.addStage')}
        </button>
      </div>
    </main>
  )
}
