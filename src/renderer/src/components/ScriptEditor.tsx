import { Fragment, useEffect, useMemo, useRef, useState } from 'react'
import {
  ArrowRight,
  BookMarked,
  Clapperboard,
  CornerUpRight,
  Ellipsis,
  Flag,
  GripVertical,
  MessageSquarePlus,
  Redo2,
  Save,
  Search,
  Sparkles,
  Split,
  StickyNote,
  Trash2,
  TriangleAlert,
  Undo2,
  Variable,
  type LucideIcon
} from 'lucide-react'
import type { Annotation, ID, ScriptLineDraft, ScriptLineType } from '../../../shared/types'
import { countWords } from '../../../shared/wordCount'
import type { MessageKey } from '../../../shared/messages'
import { askAI, linesTarget } from '../ai/assistant'
import { useAnnotations } from '../stores/annotations'
import { useCaret } from '../stores/caret'
import { useHistory } from '../stores/history'
import { useSnippets } from '../stores/snippets'
import { useLayout } from '../stores/layout'
import { askText } from '../stores/prompt'
import { useSettings, useT } from '../stores/settings'
import { useSearch } from '../stores/search'
import { useWorkspace, type SaveStatus } from '../stores/workspace'
import { analyzeFlow, ENDING_COLORS, newOption, type IssueKind } from '../utils/branching'
import { LINE_DRAG_TYPE, LINE_TEXT_DRAG_TYPE } from '../utils/lines'
import { shortcutForEvent } from '../utils/shortcuts'
import { ChoiceLine, JumpLine, SetLine } from './BranchLines'
import { LineAnnotations } from './LineAnnotations'
import { MenuButton } from './Menu'
import { SceneMarkers } from './SceneMarkers'
import { SceneNotes } from './SceneNotes'
import { SearchPanel } from './SearchPanel'
import { SnippetDialog } from './SnippetDialog'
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

function withInserted(
  lines: ScriptLineDraft[],
  index: number,
  type: ScriptLineType
): { lines: ScriptLineDraft[]; line: ScriptLineDraft } {
  const line = createLine(type)
  const next = [...lines]
  next.splice(index + 1, 0, line)
  return { lines: next, line }
}

function withRemoved(
  lines: ScriptLineDraft[],
  index: number
): { lines: ScriptLineDraft[]; focus: ID | null } {
  return {
    lines: lines.filter((_, i) => i !== index),
    focus: lines[index - 1]?.id ?? lines[index + 1]?.id ?? null
  }
}

/** `to` is the index the line ends up at; null when nothing moves. */
function withMoved(lines: ScriptLineDraft[], from: number, to: number): ScriptLineDraft[] | null {
  if (to === from || to === from + 1 || from < 0 || from >= lines.length) return null
  const next = [...lines]
  const [line] = next.splice(from, 1)
  next.splice(from < to ? to - 1 : to, 0, line)
  return next
}

/** Line edits applied to the store, shared by the buttons and the shortcuts. */
function insertLine(index: number, type: ScriptLineType): void {
  const { lines, line } = withInserted(useWorkspace.getState().lines, index, type)
  useWorkspace.getState().setLines(lines, { action: 'insert', lineId: line.id })
  useWorkspace.getState().requestFocusLine(line.id)
}

function removeLine(index: number): void {
  const { lines, focus } = withRemoved(useWorkspace.getState().lines, index)
  useWorkspace.getState().setLines(lines, { action: 'delete' })
  useWorkspace.getState().requestFocusLine(focus)
}

function moveLine(from: number, to: number): void {
  const next = withMoved(useWorkspace.getState().lines, from, to)
  if (next) useWorkspace.getState().setLines(next, { action: 'move', lineId: next[to]?.id })
}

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
  const createChapter = useWorkspace((s) => s.createChapter)
  const focusLine = useWorkspace((s) => s.focusLine)
  const focusSeq = useWorkspace((s) => s.focusSeq)
  const annotations = useAnnotations((s) => s.annotations)
  const openLineId = useAnnotations((s) => s.openLineId)
  const showNotes = useAnnotations((s) => s.show)
  const activeBranchId = useWorkspace((s) => s.activeBranchId)
  const canUndo = useHistory((s) => s.undoCount > 0)
  const canRedo = useHistory((s) => s.redoCount > 0)
  const searchOpen = useSearch((s) => s.open)
  const [dragIndex, setDragIndex] = useState<number | null>(null)
  // Insertion point while dragging: the dragged line goes before lines[dropIndex].
  const [dropIndex, setDropIndex] = useState<number | null>(null)
  const [captureFor, setCaptureFor] = useState<ID | null>(null)
  const [picked, setPicked] = useState<ID[]>([])
  const [snippetLines, setSnippetLines] = useState<ScriptLineDraft[] | null>(null)
  const createSnippet = useSnippets((s) => s.create)
  const editorRef = useRef<HTMLElement>(null)

  useLineShortcuts()
  useLineFocus(focusLine, focusSeq)

  const chapterId = chapter?.id ?? null
  const capture = chapterId !== null && captureFor === chapterId
  const allPicked = lines.length > 0 && picked.length === lines.length

  const rememberCaret = (lineId: ID, offset: number): void => {
    if (!chapterId) return
    useCaret.getState().save(chapterId, {
      lineId,
      offset,
      scroll: editorRef.current?.scrollTop ?? 0
    })
  }
  const rememberScroll = (): void => {
    if (!chapterId) return
    useCaret.getState().save(chapterId, { scroll: editorRef.current?.scrollTop ?? 0 })
  }

  // Bring back the scene's scroll position and caret when its tab becomes active.
  useEffect(() => {
    const el = editorRef.current
    if (!chapterId || !el || focusLine) return
    const caret = useCaret.getState().get(chapterId)
    if (!caret) return
    const frame = requestAnimationFrame(() => {
      el.scrollTop = caret.scroll
      if (!caret.lineId) return
      const row = el.querySelector<HTMLElement>(`[data-line-id="${caret.lineId}"]`)
      const field = row?.querySelector<HTMLTextAreaElement | HTMLInputElement>('textarea, input')
      if (!field) return
      field.focus({ preventScroll: true })
      if (field instanceof HTMLTextAreaElement) {
        const at = Math.min(caret.offset, field.value.length)
        field.setSelectionRange(at, at)
      }
    })
    return () => cancelAnimationFrame(frame)
  }, [chapterId, focusLine])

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
  // Notes of the open scene: how many sit on each line, and which have lost their line.
  const { noteCounts, lostNotes } = useMemo(() => {
    const lineIds = new Set(lines.map((l) => l.id))
    const noteCounts = new Map<ID, { total: number; open: number }>()
    const lostNotes: Annotation[] = []
    for (const a of annotations) {
      if (a.chapterId !== chapterId || !a.lineId) continue
      const count = noteCounts.get(a.lineId)
      if (count) {
        count.total++
        if (a.status === 'open') count.open++
      } else {
        noteCounts.set(a.lineId, { total: 1, open: a.status === 'open' ? 1 : 0 })
      }
      if (!lineIds.has(a.lineId)) lostNotes.push(a)
    }
    return { noteCounts, lostNotes }
  }, [annotations, chapterId, lines])

  if (!chapter) {
    return (
      <main className="editor empty" data-tour="script-editor">
        {t('editor.empty')}
      </main>
    )
  }

  const update = (index: number, patch: Partial<ScriptLineDraft>): void => {
    // Typing in one field of one line merges into a single history entry.
    const key = `${lines[index].id}:${Object.keys(patch).sort().join(',')}`
    setLines(
      lines.map((l, i) => (i === index ? { ...l, ...patch } : l)),
      { lineId: lines[index].id, key }
    )
  }
  const insertAfter = (index: number, type: ScriptLineType): void => insertLine(index, type)
  const addNextScene = async (): Promise<void> => {
    const title = await askText(t('tree.newPrompt', { kind: t('kind.scene') }))
    if (title) await createChapter({ kind: 'scene', parentId: chapter.parentId, title })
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
  // The picked lines go to the AI chat as quoted script, so a reply can replace them.
  const askPicked = (): void => {
    const target = linesTarget(picked, chapter.id, lines, characters, {
      stage: t('line.stage'),
      narration: t('speaker.narration')
    })
    if (target) askAI(target)
  }

  return (
    <main className="editor" data-tour="script-editor" ref={editorRef} onScroll={rememberScroll}>
      {searchOpen && <SearchPanel />}
      <div className="editor-head">
        <h2>{chapter.title}</h2>
        <SceneMarkers key={chapter.id} chapter={chapter} />
        <span className={`save-status ${saveStatus}`}>{t(STATUS_KEY[saveStatus])}</span>
        <span>{t('common.words', { n: countWords(lines) })}</span>
        <span className="row-actions always">
          <button
            className="icon-btn"
            onClick={() => useHistory.getState().undo()}
            disabled={!canUndo}
            title={t('history.undo')}
            aria-label={t('history.undo')}
          >
            <Undo2 />
          </button>
          <button
            className="icon-btn"
            onClick={() => useHistory.getState().redo()}
            disabled={!canRedo}
            title={t('history.redo')}
            aria-label={t('history.redo')}
          >
            <Redo2 />
          </button>
          <button
            className="icon-btn"
            data-tour="search-button"
            onClick={() => useSearch.getState().show(true)}
            title={t('search.open')}
            aria-label={t('search.open')}
          >
            <Search />
          </button>
          <button
            className="icon-btn"
            aria-pressed={capture}
            onClick={() => {
              setCaptureFor((value) => (value === chapterId ? null : chapterId))
              setPicked([])
            }}
            title={t('snippet.pickLines')}
            aria-label={t('snippet.pickLines')}
          >
            <BookMarked />
          </button>
        </span>
        <button
          className="ghost"
          title={capture && picked.length > 0 ? undefined : t('editor.askAIHint')}
          onClick={() => (capture && picked.length > 0 ? askPicked() : askAI())}
        >
          <Sparkles />
          {capture && picked.length > 0
            ? t('editor.askAILines', { n: picked.length })
            : t('editor.askAI')}
        </button>
        <button className="ghost" onClick={() => void flush()} disabled={saveStatus === 'saved'}>
          <Save />
          {t('editor.saveNow')}
        </button>
      </div>
      <SceneNotes key={chapter.id} chapter={chapter} words={countWords(lines)} />

      {capture && (
        <div className="snippet-capture">
          <BookMarked />
          <span>{t('snippet.selectedLines', { n: picked.length })}</span>
          <button
            className="ghost"
            disabled={lines.length === 0}
            onClick={() => setPicked(allPicked ? [] : lines.map((line) => line.id))}
          >
            {t(allPicked ? 'snippet.unselectAll' : 'snippet.selectAll')}
          </button>
          <button
            className="primary"
            disabled={picked.length === 0}
            onClick={() => setSnippetLines(lines.filter((line) => picked.includes(line.id)))}
          >
            {t('snippet.saveSelected')}
          </button>
          <button
            className="ghost"
            onClick={() => {
              setCaptureFor(null)
              setPicked([])
            }}
          >
            {t('common.cancel')}
          </button>
        </div>
      )}

      {lostNotes.length > 0 && (
        <div className="scene-end lost-notes">
          <StickyNote />
          {t('annotation.orphaned', { n: lostNotes.length })}
          <button
            className="scene-end-link"
            onClick={() => {
              // The notes are the first section of the right panel, so opening it shows them.
              useLayout.getState().showPanels()
            }}
          >
            {t('annotation.review')}
          </button>
        </div>
      )}

      <ol className="lines">
        {lines.map((line, i) => {
          const speaker =
            line.type === 'dialogue' ? characters.find((c) => c.id === line.characterId) : undefined
          const issues = lineIssues.get(line.id)
          const notes = noteCounts.get(line.id)
          const TypeIcon = TYPE_ICON[line.type]
          const monologue = line.type === 'dialogue' && Boolean(speaker && line.monologue)
          const narration = line.type === 'dialogue' && !speaker && Boolean(line.narration)
          const dropClass = showDrop
            ? dropIndex === i
              ? 'drop-before'
              : dropIndex === lines.length && i === lines.length - 1
                ? 'drop-after'
                : ''
            : ''
          const row = (
            <li
              data-line-id={line.id}
              tabIndex={-1}
              className={`line ${line.type} ${monologue ? 'monologue' : ''} ${
                issues ? 'has-issue' : ''
              } ${dragIndex === i ? 'dragging' : ''} ${dropClass}`}
              style={
                speaker ? ({ '--char-color': speaker.color } as React.CSSProperties) : undefined
              }
              onDragOver={(e) => {
                if (dragIndex === null || !e.dataTransfer.types.includes(LINE_DRAG_TYPE)) return
                e.preventDefault()
                e.dataTransfer.dropEffect = 'move'
                const r = e.currentTarget.getBoundingClientRect()
                setDropIndex(e.clientY < r.top + r.height / 2 ? i : i + 1)
              }}
              onDrop={(e) => {
                if (dragIndex === null || dropIndex === null) return
                e.preventDefault()
                moveLine(dragIndex, dropIndex)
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
                  e.dataTransfer.setData(LINE_DRAG_TYPE, line.id)
                  setDragIndex(i)
                }}
                onDragEnd={endDrag}
                onKeyDown={(e) => {
                  if (e.key !== 'ArrowUp' && e.key !== 'ArrowDown') return
                  e.preventDefault()
                  const to = e.key === 'ArrowUp' ? i - 1 : i + 2
                  if (to < 0 || to > lines.length) return
                  moveLine(i, to)
                  requestAnimationFrame(() =>
                    document.querySelector<HTMLElement>(`[data-grip="${line.id}"]`)?.focus()
                  )
                }}
              >
                <GripVertical />
              </button>
              {capture && (
                <input
                  type="checkbox"
                  className="line-pick"
                  checked={picked.includes(line.id)}
                  aria-label={t('snippet.pickLine')}
                  onChange={() =>
                    setPicked((current) =>
                      current.includes(line.id)
                        ? current.filter((id) => id !== line.id)
                        : [...current, line.id]
                    )
                  }
                />
              )}
              {line.type === 'dialogue' ? (
                <SpeakerPicker
                  characters={characters}
                  value={line.characterId}
                  monologue={Boolean(line.monologue)}
                  narration={Boolean(line.narration)}
                  onChange={(characterId, isMonologue, isNarration) =>
                    update(i, { characterId, monologue: isMonologue, narration: isNarration })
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
                      : narration
                        ? 'line.narrationPlaceholder'
                        : monologue
                          ? 'line.monologuePlaceholder'
                          : 'line.dialoguePlaceholder'
                  )}
                  onChange={(e) => update(i, { content: e.target.value })}
                  onFocus={() => useCaret.getState().setActiveLine(line.id)}
                  onClick={(e) => rememberCaret(line.id, e.currentTarget.selectionStart)}
                  onKeyUp={(e) => rememberCaret(line.id, e.currentTarget.selectionStart)}
                  onSelect={(e) => rememberCaret(line.id, e.currentTarget.selectionStart)}
                  onBlur={(e) => rememberCaret(line.id, e.currentTarget.selectionStart)}
                  onDragStart={(e) => {
                    // Dragged text carries its line, so the AI chat can offer to replace it.
                    const { selectionStart, selectionEnd } = e.currentTarget
                    if (selectionStart === selectionEnd) return
                    e.dataTransfer.setData(
                      LINE_TEXT_DRAG_TYPE,
                      JSON.stringify({ lineId: line.id, start: selectionStart, end: selectionEnd })
                    )
                  }}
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
              {notes && (
                <button
                  type="button"
                  className={`line-notes-badge ${notes.open ? '' : 'done'}`}
                  title={t('annotation.count', { n: notes.total })}
                  aria-label={t('annotation.count', { n: notes.total })}
                  aria-expanded={openLineId === line.id}
                  onClick={() => showNotes(line.id)}
                >
                  <StickyNote />
                  <span className="count">{notes.open || notes.total}</span>
                </button>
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
                <button
                  className="icon-btn"
                  onClick={() => showNotes(line.id, { compose: true })}
                  title={t('annotation.add')}
                  aria-label={t('annotation.add')}
                  disabled={activeBranchId !== null}
                >
                  <StickyNote />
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
                  onClick={() => removeLine(i)}
                  title={t('line.delete')}
                  aria-label={t('line.delete')}
                >
                  <Trash2 />
                </button>
              </span>
            </li>
          )
          return (
            <Fragment key={line.id}>
              {row}
              {openLineId === line.id && <LineAnnotations line={line} chapterId={chapter.id} />}
            </Fragment>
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
          onAddNext={() => void addNextScene()}
        />
      )}
      {snippetLines && (
        <SnippetDialog
          title={t('snippet.saveSelected')}
          count={snippetLines.length}
          onClose={() => setSnippetLines(null)}
          onSave={async (input) => {
            const ok = await createSnippet({ ...input, lines: snippetLines })
            if (ok) {
              setSnippetLines(null)
              setCaptureFor(null)
              setPicked([])
            }
          }}
        />
      )}
    </main>
  )
}

/**
 * Shortcuts for the focused line, plus undo and redo for the script. Keys are handled before the
 * page so the menu accelerators do not fire as well; inputs outside the lines keep their own undo.
 */
function useLineShortcuts(): void {
  useEffect(() => {
    const isMac = window.api.platform === 'darwin'
    const onKeyDown = (e: KeyboardEvent): void => {
      if (e.defaultPrevented || e.isComposing) return
      const command = shortcutForEvent(e, useSettings.getState().settings.shortcuts, isMac)
      if (!command) return
      const target = e.target as HTMLElement | null
      const row = target ? target.closest<HTMLElement>('li.line') : null
      const isText =
        target instanceof HTMLTextAreaElement ||
        target instanceof HTMLInputElement ||
        Boolean(target?.isContentEditable)
      if (command === 'undo' || command === 'redo') {
        if (isText && !row) return
        e.preventDefault()
        e.stopPropagation()
        useHistory.getState()[command]()
        return
      }
      const index = useWorkspace.getState().lines.findIndex((l) => l.id === row?.dataset.lineId)
      if (index < 0) return
      e.preventDefault()
      e.stopPropagation()
      if (command === 'insertDialogue' || command === 'insertStage') {
        insertLine(index, command === 'insertDialogue' ? 'dialogue' : 'stage')
      } else {
        moveLine(index, command === 'moveLineUp' ? index - 1 : index + 2)
      }
    }
    window.addEventListener('keydown', onKeyDown, true)
    return () => window.removeEventListener('keydown', onKeyDown, true)
  }, [])
}

/** Scrolls to and focuses the line asked for by search, checks, undo or redo. */
function useLineFocus(lineId: ID | null, seq: number): void {
  useEffect(() => {
    if (!lineId) return
    const row = document.querySelector<HTMLElement>(`[data-line-id="${lineId}"]`)
    if (!row) return
    row.scrollIntoView({ block: 'center' })
    const field = row.querySelector<HTMLElement>('textarea, input')
    ;(field ?? row).focus({ preventScroll: true })
  }, [lineId, seq])
}

interface SceneEndProps {
  chapterId: ID
  flow: NonNullable<ReturnType<typeof analyzeFlow>>
  endingColor?: string
  endingLabel?: string
  onOpen(id: ID): void
  onAddNext(): void
}

/** Tells the writer where the story goes after the last line of this scene. */
function SceneEnd({
  chapterId,
  flow,
  endingColor,
  endingLabel,
  onOpen,
  onAddNext
}: SceneEndProps): React.JSX.Element {
  const t = useT()
  const next = flow.edges.find((e) => e.kind === 'next' && e.source === chapterId)
  const nextScene = next && flow.scenes.find((s) => s.id === next.target)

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
  if (flow.unfinished.has(chapterId)) {
    return (
      <div className="scene-end unfinished">
        <Ellipsis />
        {t('sceneEnd.unfinished')}
        <button className="scene-end-link" onClick={onAddNext}>
          {t('sceneEnd.addNext')}
        </button>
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
