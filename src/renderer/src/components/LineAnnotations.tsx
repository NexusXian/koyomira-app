import { useEffect, useMemo, useRef, useState } from 'react'
import { Plus } from 'lucide-react'
import type { ID, ScriptLineDraft } from '../../../shared/types'
import { useAnnotations } from '../stores/annotations'
import { useT } from '../stores/settings'
import { useWorkspace } from '../stores/workspace'
import { AnnotationCard } from './AnnotationCard'

/** The notes on one script line, expanded under the line in the editor. */
export function LineAnnotations({
  line,
  chapterId
}: {
  line: ScriptLineDraft
  chapterId: ID
}): React.JSX.Element {
  const annotations = useAnnotations((s) => s.annotations)
  const focusId = useAnnotations((s) => s.focusId)
  const activeBranchId = useWorkspace((s) => s.activeBranchId)
  const notes = useMemo(
    () => annotations.filter((a) => a.lineId === line.id),
    [annotations, line.id]
  )

  const close = (): void => {
    useAnnotations.getState().show(null)
    useWorkspace.getState().requestFocusLine(line.id)
  }

  return (
    <li className="line-notes" onKeyDown={(e) => e.key === 'Escape' && close()}>
      {notes.map((a) => (
        <AnnotationCard key={a.id} annotation={a} attention={a.id === focusId} />
      ))}
      {!activeBranchId && <Composer line={line} chapterId={chapterId} />}
    </li>
  )
}

function Composer({
  line,
  chapterId
}: {
  line: ScriptLineDraft
  chapterId: ID
}): React.JSX.Element {
  const t = useT()
  const create = useAnnotations((s) => s.create)
  const composing = useAnnotations((s) => s.composing)
  const [draft, setDraft] = useState('')
  const [saving, setSaving] = useState(false)
  const field = useRef<HTMLTextAreaElement>(null)

  useEffect(() => {
    if (!composing) return
    field.current?.focus()
    useAnnotations.setState({ composing: false })
  }, [composing])

  const submit = async (): Promise<void> => {
    const body = draft.trim()
    if (!body || saving) return
    setSaving(true)
    const ok = await create(chapterId, line, body)
    setSaving(false)
    if (ok) setDraft('')
  }
  const submitOn = (e: React.KeyboardEvent): void => {
    if (e.key !== 'Enter' || !(e.metaKey || e.ctrlKey) || e.nativeEvent.isComposing) return
    e.preventDefault()
    void submit()
  }

  return (
    <div className="annotation-composer">
      <textarea
        ref={field}
        rows={2}
        value={draft}
        maxLength={5000}
        placeholder={t('annotation.placeholder')}
        aria-label={t('annotation.add')}
        onChange={(e) => setDraft(e.target.value)}
        onKeyDown={submitOn}
      />
      <button
        type="button"
        className="primary"
        disabled={!draft.trim() || saving}
        onClick={() => void submit()}
      >
        <Plus />
        {t('annotation.add')}
      </button>
    </div>
  )
}
