import { useMemo, useState } from 'react'
import {
  ArrowRight,
  Clapperboard,
  CornerUpRight,
  Ellipsis,
  Flag,
  GripVertical,
  MessageSquarePlus,
  Save,
  Split,
  Trash2,
  TriangleAlert,
  Variable,
  type LucideIcon
} from 'lucide-react'
import type { ID, ScriptLineDraft, ScriptLineType } from '../../../shared/types'
import { countWords } from '../../../shared/wordCount'
import type { MessageKey } from '../../../shared/messages'
import { useT } from '../stores/settings'
import { useWorkspace, type SaveStatus } from '../stores/workspace'
import { analyzeFlow, ENDING_COLORS, newOption, type IssueKind } from '../utils/branching'
import { ChoiceLine, JumpLine, SetLine } from './BranchLines'
import { MenuButton } from './Menu'
import { SceneMarkers } from './SceneMarkers'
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
  jump: 'line.jump',
  set: 'line.set'
}

const TYPE_ICON: Partial<Record<ScriptLineType, LucideIcon>> = {
  stage: Clapperboard,
  choice: Split,
  jump: CornerUpRight,
  set: Variable
}

const BRANCH_TYPES = ['choice', 'jump', 'set'] as const
const INSERT_KEY = {
  choice: 'line.insertChoice',
  jump: 'line.insertJump',
  set: 'line.insertSet'
} as const
const ADD_KEY = { choice: 'line.addChoice', jump: 'line.addJump', set: 'line.addSet' } as const

function createLine(type: ScriptLineType): ScriptLineDraft {
  const line: ScriptLineDraft = { id: crypto.randomUUID(), type, content: '' }
  if (type === 'choice') line.options = [newOption(), newOption()]
  if (type === 'jump') line.jumpTargetChapterId = null
  return line
}

const DRAG_TYPE = 'application/x-koyomira-line'

export function ScriptEditor(): React.JSX.Element {
  const t = useT()
  const chapter = useWorkspace((s) => s.chapters.find((c) => c.id === s.activeChapterId))
  const lines = useWorkspace((s) => s.lines)
  const characters = useWorkspace((s) => s.characters)
  const chapters = useWorkspace((s) => s.chapters)
  const variables = useWorkspace((s) => s.variables)
  const openChapter = useWorkspace((s) => s.openChapter)
  const setLines = useWorkspace((s) => s.setLines)
  const saveStatus = useWorkspace((s) => s.saveStatus)
  const flush = useWorkspace((s) => s.flush)
  const [dragIndex, setDragIndex] = useState<number | null>(null)
  // Insertion point while dragging: the dragged line goes before lines[dropIndex].
  const [dropIndex, setDropIndex] = useState<number | null>(null)

  // Only this scene's lines are loaded, so scene reachability is left to the flow chart.
  const flow = useMemo(
    () => (chapter ? analyzeFlow(chapters, new Map([[chapter.id, lines]]), variables) : null),
    [chapter, chapters, lines, variables]
  )
  const lineIssues = useMemo(() => {
    const map = new Map<ID, IssueKind[]>()
    for (const issue of flow?.issues ?? []) {
      if (issue.lineId) map.set(issue.lineId, [...(map.get(issue.lineId) ?? []), issue.kind])
    }
    return map
  }, [flow])

  if (!chapter) return <main className="editor empty">{t('editor.empty')}</main>

  const update = (index: number, patch: Partial<ScriptLineDraft>): void => {
    setLines(lines.map((l, i) => (i === index ? { ...l, ...patch } : l)))
  }
  const insertAfter = (index: number, type: ScriptLineType): void => {
    const next = [...lines]
    next.splice(index + 1, 0, createLine(type))
    setLines(next)
  }
  const remove = (index: number): void => setLines(lines.filter((_, i) => i !== index))
  const move = (from: number, to: number): void => {
    if (to === from || to === from + 1) return
    const next = [...lines]
    const [line] = next.splice(from, 1)
    next.splice(from < to ? to - 1 : to, 0, line)
    setLines(next)
  }
  const endDrag = (): void => {
    setDragIndex(null)
    setDropIndex(null)
  }
  // A no-op drop (onto the line's own position) shows no indicator.
  const showDrop =
    dragIndex !== null &&
    dropIndex !== null &&
    dropIndex !== dragIndex &&
    dropIndex !== dragIndex + 1

  return (
    <main className="editor">
      <div className="editor-head">
        <h2>{chapter.title}</h2>
        <SceneMarkers key={chapter.id} chapter={chapter} />
        <span className={`save-status ${saveStatus}`}>{t(STATUS_KEY[saveStatus])}</span>
        <span>{t('common.words', { n: countWords(lines) })}</span>
        <button className="ghost" onClick={() => void flush()} disabled={saveStatus === 'saved'}>
          <Save />
          {t('editor.saveNow')}
        </button>
      </div>

      <ol className="lines">
        {lines.map((line, i) => {
          const speaker =
            line.type === 'dialogue' ? characters.find((c) => c.id === line.characterId) : undefined
          const issues = lineIssues.get(line.id)
          const TypeIcon = TYPE_ICON[line.type]
          const monologue = line.type === 'dialogue' && Boolean(speaker && line.monologue)
          const dropClass = showDrop
            ? dropIndex === i
              ? 'drop-before'
              : dropIndex === lines.length && i === lines.length - 1
                ? 'drop-after'
                : ''
            : ''
          return (
            <li
              key={line.id}
              className={`line ${line.type} ${monologue ? 'monologue' : ''} ${
                issues ? 'has-issue' : ''
              } ${dragIndex === i ? 'dragging' : ''} ${dropClass}`}
              style={
                speaker ? ({ '--char-color': speaker.color } as React.CSSProperties) : undefined
              }
              onDragOver={(e) => {
                if (dragIndex === null || !e.dataTransfer.types.includes(DRAG_TYPE)) return
                e.preventDefault()
                e.dataTransfer.dropEffect = 'move'
                const r = e.currentTarget.getBoundingClientRect()
                setDropIndex(e.clientY < r.top + r.height / 2 ? i : i + 1)
              }}
              onDrop={(e) => {
                if (dragIndex === null || dropIndex === null) return
                e.preventDefault()
                move(dragIndex, dropIndex)
                endDrag()
              }}
            >
              <button
                type="button"
                className="line-grip"
                data-grip={line.id}
                draggable
                title={t('line.dragHint')}
                aria-label={t('line.dragHint')}
                onDragStart={(e) => {
                  const li = e.currentTarget.closest('li')
                  if (li) e.dataTransfer.setDragImage(li, 20, 16)
                  e.dataTransfer.effectAllowed = 'move'
                  e.dataTransfer.setData(DRAG_TYPE, line.id)
                  setDragIndex(i)
                }}
                onDragEnd={endDrag}
                onKeyDown={(e) => {
                  if (e.key !== 'ArrowUp' && e.key !== 'ArrowDown') return
                  e.preventDefault()
                  const to = e.key === 'ArrowUp' ? i - 1 : i + 2
                  if (to < 0 || to > lines.length) return
                  move(i, to)
                  requestAnimationFrame(() =>
                    document.querySelector<HTMLElement>(`[data-grip="${line.id}"]`)?.focus()
                  )
                }}
              >
                <GripVertical />
              </button>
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
                <span className="line-type">
                  {TypeIcon && <TypeIcon />}
                  {t(TYPE_KEY[line.type])}
                </span>
              )}
              {line.type === 'choice' ? (
                <ChoiceLine line={line} onChange={(patch) => update(i, patch)} />
              ) : line.type === 'jump' ? (
                <JumpLine line={line} onChange={(patch) => update(i, patch)} />
              ) : line.type === 'set' ? (
                <SetLine line={line} onChange={(patch) => update(i, patch)} />
              ) : (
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
              )}
              {issues && (
                <span
                  className="line-issue"
                  role="img"
                  aria-label={issues.map((k) => t(`issue.${k}`)).join('\n')}
                  title={issues.map((k) => t(`issue.${k}`)).join('\n')}
                >
                  <TriangleAlert />
                </span>
              )}
              <span className="row-actions">
                <button
                  className="icon-btn"
                  onClick={() => insertAfter(i, 'dialogue')}
                  title={t('line.insertDialogue')}
                >
                  <MessageSquarePlus />
                  {t('line.addDialogue')}
                </button>
                <button
                  className="icon-btn"
                  onClick={() => insertAfter(i, 'stage')}
                  title={t('line.insertStage')}
                >
                  <Clapperboard />
                  {t('line.addStage')}
                </button>
                <MenuButton
                  className="icon-btn"
                  title={t('line.insertMore')}
                  align="end"
                  items={BRANCH_TYPES.map((type) => {
                    const Icon = TYPE_ICON[type]!
                    return {
                      key: type,
                      label: t(INSERT_KEY[type]),
                      icon: <Icon />,
                      onSelect: () => insertAfter(i, type)
                    }
                  })}
                >
                  <Ellipsis />
                </MenuButton>
                <button
                  className="icon-btn danger"
                  onClick={() => remove(i)}
                  title={t('line.delete')}
                  aria-label={t('line.delete')}
                >
                  <Trash2 />
                </button>
              </span>
            </li>
          )
        })}
      </ol>

      <div className="row-actions always add-line">
        <button className="ghost" onClick={() => insertAfter(lines.length - 1, 'dialogue')}>
          <MessageSquarePlus />
          {t('line.addDialogue')}
        </button>
        <button className="ghost" onClick={() => insertAfter(lines.length - 1, 'stage')}>
          <Clapperboard />
          {t('line.addStage')}
        </button>
        <span className="add-line-sep" />
        {BRANCH_TYPES.map((type) => {
          const Icon = TYPE_ICON[type]!
          return (
            <button
              key={type}
              className={`ghost add-${type}`}
              onClick={() => insertAfter(lines.length - 1, type)}
            >
              <Icon />
              {t(ADD_KEY[type])}
            </button>
          )
        })}
      </div>

      {flow && (
        <SceneEnd
          chapterId={chapter.id}
          flow={flow}
          endingColor={chapter.endingType ? ENDING_COLORS[chapter.endingType] : undefined}
          endingLabel={
            chapter.endingType ? chapter.endingName || t(`ending.${chapter.endingType}`) : undefined
          }
          onOpen={(id) => void openChapter(id)}
        />
      )}
    </main>
  )
}

interface SceneEndProps {
  chapterId: ID
  flow: NonNullable<ReturnType<typeof analyzeFlow>>
  endingColor?: string
  endingLabel?: string
  onOpen(id: ID): void
}

/** Tells the writer where the story goes after the last line of this scene. */
function SceneEnd({
  chapterId,
  flow,
  endingColor,
  endingLabel,
  onOpen
}: SceneEndProps): React.JSX.Element {
  const t = useT()
  const next = flow.edges.find((e) => e.kind === 'next' && e.source === chapterId)
  const nextScene = next && flow.scenes.find((s) => s.id === next.target)
  const deadEnd = flow.issues.some((i) => i.kind === 'deadEnd' && i.chapterId === chapterId)

  if (endingLabel) {
    return (
      <div className="scene-end ending" style={{ '--ending': endingColor } as React.CSSProperties}>
        <Flag />
        {t('sceneEnd.ending', { name: endingLabel })}
      </div>
    )
  }
  if (nextScene) {
    return (
      <div className="scene-end next">
        <ArrowRight />
        {t('sceneEnd.next')}
        <button className="scene-end-link" onClick={() => onOpen(nextScene.id)}>
          {nextScene.title}
        </button>
      </div>
    )
  }
  if (deadEnd) {
    return (
      <div className="scene-end dead">
        <TriangleAlert />
        {t('sceneEnd.deadEnd')}
      </div>
    )
  }
  return (
    <div className="scene-end branch">
      <Split />
      {t('sceneEnd.branch')}
    </div>
  )
}
