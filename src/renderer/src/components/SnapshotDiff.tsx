import { useEffect, useMemo, useState } from 'react'
import { createPortal } from 'react-dom'
import { ArrowRight, RotateCcw, Trash2, X } from 'lucide-react'
import type { ID, ScriptLineDraft, SnapshotDetail, SnapshotMeta } from '../../../shared/types'
import { diffLines, diffStats, type LineDiff } from '../../../shared/diff'
import type { MessageKey } from '../../../shared/messages'
import { useSettings, useT } from '../stores/settings'
import { useWorkspace } from '../stores/workspace'
import { copyLine, normalizeDraft, type LineScope } from '../utils/lines'

const KIND_KEY: Record<LineDiff['kind'], MessageKey> = {
  same: 'snapshot.diffSame',
  added: 'snapshot.diffAdded',
  removed: 'snapshot.diffRemoved',
  changed: 'snapshot.diffChanged'
}

const TYPE_KEY = {
  dialogue: 'line.dialogue',
  stage: 'line.stage',
  choice: 'line.choice',
  jump: 'line.jump',
  set: 'line.set'
} as const satisfies Record<ScriptLineDraft['type'], MessageKey>

interface Props {
  older: SnapshotMeta
  newer: SnapshotMeta
  onClose(): void
}

/** Side-by-side line comparison of two snapshots of the open scene. */
export function SnapshotDiff({ older, newer, onClose }: Props): React.JSX.Element {
  const t = useT()
  const language = useSettings((s) => s.settings.language)
  const characters = useWorkspace((s) => s.characters)
  const chapters = useWorkspace((s) => s.chapters)
  const [docs, setDocs] = useState<[SnapshotDetail, SnapshotDetail] | null>(null)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    let live = true
    Promise.all([window.api.snapshots.get(older.id), window.api.snapshots.get(newer.id)])
      .then((pair) => {
        if (live) setDocs(pair)
      })
      .catch((err: unknown) => {
        if (live) setError(err instanceof Error ? err.message : String(err))
      })
    return () => {
      live = false
    }
  }, [older.id, newer.id])

  const titles = useMemo(() => new Map(chapters.map((c) => [c.id, c.title])), [chapters])
  const rows = useMemo(() => (docs ? diffLines(docs[0].lines, docs[1].lines) : []), [docs])
  const stats = useMemo(() => diffStats(rows), [rows])
  const speakers = useMemo(() => new Map(characters.map((c) => [c.id, c.name])), [characters])

  const lineText = (line: ScriptLineDraft): string => {
    if (line.type === 'choice') {
      return (line.options ?? [])
        .map((o) => o.text)
        .filter(Boolean)
        .join(' / ')
    }
    if (line.type === 'jump') {
      return line.jumpTargetChapterId ? (titles.get(line.jumpTargetChapterId) ?? '?') : ''
    }
    return line.content
  }
  const lineKind = (line: ScriptLineDraft): string => {
    if (line.type !== 'dialogue') return t(TYPE_KEY[line.type])
    if (line.characterId) return speakers.get(line.characterId) ?? t('speaker.none')
    return line.narration ? t('speaker.narration') : t('speaker.none')
  }

  const scope = (): LineScope => {
    const ws = useWorkspace.getState()
    return {
      characterIds: new Set(ws.characters.map((c) => c.id)),
      sceneIds: new Set(ws.chapters.filter((c) => c.kind === 'scene').map((c) => c.id)),
      variableIds: new Set(ws.variables.map((v) => v.id))
    }
  }

  const apply = async (row: LineDiff, index: number): Promise<void> => {
    const ws = useWorkspace.getState()
    if (!ws.activeChapterId) return
    const limit = scope()
    let next!: ScriptLineDraft[]
    let focus: ID | null = null
    if (row.kind === 'changed' && row.before && row.after) {
      next = ws.lines.map((line) =>
        line.id === row.after!.id ? normalizeDraft({ ...row.before!, id: line.id }, limit) : line
      )
      focus = row.after.id
    } else if (row.kind === 'removed' && row.before) {
      const restored = copyLine(row.before, limit)
      let at = 0
      const currentIds = new Set(ws.lines.map((l) => l.id))
      for (let i = 0; i < index; i++) {
        const id = rows[i].after?.id
        if (id && currentIds.has(id)) at = ws.lines.findIndex((l) => l.id === id) + 1
      }
      next = [...ws.lines.slice(0, at), restored, ...ws.lines.slice(at)]
      focus = restored.id
    } else if (row.kind === 'added' && row.after) {
      if (!window.confirm(t('snapshot.diffRemoveConfirm'))) return
      next = ws.lines.filter((line) => line.id !== row.after!.id)
    } else {
      return
    }
    ws.setLines(next, {
      action: 'restore',
      ...(focus === null ? {} : { lineId: focus })
    })
    await ws.flush()
    if (focus) ws.requestFocusLine(focus)
  }

  const goTo = (line: ScriptLineDraft | undefined): void => {
    if (!line) return
    const exists = useWorkspace.getState().lines.some((l) => l.id === line.id)
    if (!exists) return
    useWorkspace.getState().requestFocusLine(line.id)
    onClose()
  }

  return createPortal(
    <div className="modal-backdrop" onMouseDown={onClose}>
      <div
        className="modal snapshot-diff"
        role="dialog"
        aria-label={t('snapshot.diffTitle')}
        onMouseDown={(e) => e.stopPropagation()}
        onKeyDown={(e) => e.key === 'Escape' && onClose()}
      >
        <div className="snapshot-diff-head">
          <div>
            <h3>{t('snapshot.diffTitle')}</h3>
            <p className="muted">
              {new Date(older.createdAt).toLocaleString(language)} <ArrowRight />{' '}
              {new Date(newer.createdAt).toLocaleString(language)}
            </p>
          </div>
          <button className="icon-btn" onClick={onClose} aria-label={t('common.close')}>
            <X />
          </button>
        </div>
        <p className="snapshot-diff-stats">
          {t('snapshot.diffStats', {
            added: stats.added,
            removed: stats.removed,
            changed: stats.changed
          })}
        </p>
        {error && <p className="field-error">{error}</p>}
        {!docs && !error && <p className="muted">{t('snapshot.diffLoading')}</p>}
        {docs && rows.length === 0 && <p className="muted">{t('snapshot.diffEmpty')}</p>}
        {docs && rows.length > 0 && (
          <ol className="diff-list">
            {rows.map((row, index) => {
              const shown = row.after ?? row.before
              if (!shown) return null
              return (
                <li
                  key={`${row.kind}:${row.after?.id ?? row.before?.id ?? index}`}
                  className={`diff-row ${row.kind}`}
                >
                  <span className="diff-kind">{t(KIND_KEY[row.kind])}</span>
                  <div className="diff-body">
                    <span className="diff-meta">
                      {lineKind(shown)}
                      <span className="muted-inline">{t(TYPE_KEY[shown.type])}</span>
                    </span>
                    {row.kind === 'changed' ? (
                      <>
                        <span className="diff-before">{lineText(row.before!)}</span>
                        <span className="diff-after">{lineText(row.after!)}</span>
                      </>
                    ) : (
                      <span className={row.kind === 'removed' ? 'diff-before' : 'diff-after'}>
                        {lineText(shown)}
                      </span>
                    )}
                  </div>
                  <span className="diff-actions">
                    {row.after && (
                      <button
                        className="icon-btn"
                        title={t('snapshot.diffGoTo')}
                        aria-label={t('snapshot.diffGoTo')}
                        onClick={() => goTo(row.after)}
                      >
                        <ArrowRight />
                      </button>
                    )}
                    {row.kind === 'added' ? (
                      <button
                        className="icon-btn danger"
                        title={t('snapshot.diffRemoveLine')}
                        aria-label={t('snapshot.diffRemoveLine')}
                        onClick={() => void apply(row, index)}
                      >
                        <Trash2 />
                      </button>
                    ) : (
                      <button
                        className="icon-btn"
                        title={t('snapshot.diffRestoreLine')}
                        aria-label={t('snapshot.diffRestoreLine')}
                        onClick={() => void apply(row, index)}
                      >
                        <RotateCcw />
                      </button>
                    )}
                  </span>
                </li>
              )
            })}
          </ol>
        )}
        <div className="modal-actions">
          <button onClick={onClose}>{t('common.close')}</button>
          <button
            className="primary"
            disabled={!docs}
            onClick={() => {
              if (window.confirm(t('snapshot.confirmRestore'))) {
                void useWorkspace.getState().restoreSnapshot(newer.id)
                onClose()
              }
            }}
          >
            <RotateCcw />
            {t('snapshot.diffRestoreWhole')}
          </button>
        </div>
      </div>
    </div>,
    document.body
  )
}
