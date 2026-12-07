import { useState } from 'react'
import { createPortal } from 'react-dom'
import { Check, X } from 'lucide-react'
import type { Chapter, ExportFormat, ExportOptions, ID } from '../../../shared/types'
import { EXPORT_FORMATS } from '../../../shared/types'
import type { MessageKey } from '../../../shared/messages'
import { useTutorialOffer } from '../onboarding/useTutorialOffer'
import { useT } from '../stores/settings'
import { useWorkspace } from '../stores/workspace'

const FORMAT_KEY: Record<ExportFormat, MessageKey> = {
  txt: 'export.format.txt',
  markdown: 'export.format.markdown',
  html: 'export.format.html',
  json: 'export.format.json',
  pdf: 'export.format.pdf',
  docx: 'export.format.docx'
}

const OPTION_KEY = {
  includeChapterTitle: 'export.option.chapterTitle',
  includeSceneTitle: 'export.option.sceneTitle',
  includeCharacterName: 'export.option.characterName',
  includeNarrationMarker: 'export.option.narrationMarker',
  includeOptions: 'export.option.options',
  includeSummary: 'export.option.summary'
} as const

type Flags = Omit<ExportOptions, 'format' | 'chapterIds'>

const ALL_ON: Flags = {
  includeChapterTitle: true,
  includeSceneTitle: true,
  includeCharacterName: true,
  includeNarrationMarker: true,
  includeOptions: true,
  includeSummary: false
}

/** Chooses a text format, the chapters to export and what the file contains. */
export function ExportDialog({ onClose }: { onClose(): void }): React.JSX.Element {
  const t = useT()
  const chapters = useWorkspace((s) => s.chapters)
  const exportScript = useWorkspace((s) => s.exportScript)
  const [format, setFormat] = useState<ExportFormat>('markdown')
  // Empty means everything, so a fresh dialog never hides anything.
  const [selected, setSelected] = useState<ID[]>([])
  const [flags, setFlags] = useState<Flags>(ALL_ON)
  const [busy, setBusy] = useState(false)
  useTutorialOffer('export')

  const root = chapters.filter((c) => c.parentId === null)
  const scenesOf = (id: ID): Chapter[] => chapters.filter((c) => c.parentId === id)
  const checked = (id: ID): boolean => selected.length === 0 || selected.includes(id)
  const toggle = (ids: ID[]): void =>
    setSelected((current) => {
      // With nothing excluded, every id but the toggled ones is selected.
      const base = current.length ? current : chapters.map((c) => c.id)
      const all = ids.every((id) => base.includes(id))
      return all
        ? base.filter((id) => !ids.includes(id))
        : [...base, ...ids.filter((id) => !base.includes(id))]
    })

  const submit = async (): Promise<void> => {
    setBusy(true)
    const ok = await exportScript({
      format,
      chapterIds: selected.length ? selected : undefined,
      ...flags
    })
    setBusy(false)
    if (ok) onClose()
  }

  return createPortal(
    <div className="modal-backdrop" onMouseDown={onClose}>
      <div
        className="modal export-dialog"
        role="dialog"
        aria-label={t('export.title')}
        onMouseDown={(e) => e.stopPropagation()}
        onKeyDown={(e) => e.key === 'Escape' && onClose()}
      >
        <label className="modal-title">{t('export.title')}</label>
        <div
          className="segmented export-formats"
          role="radiogroup"
          aria-label={t('export.format')}
          data-tour="export-formats"
        >
          {EXPORT_FORMATS.map((f) => (
            <button
              key={f}
              type="button"
              role="radio"
              aria-checked={format === f}
              className={format === f ? 'selected' : ''}
              onClick={() => setFormat(f)}
            >
              {t(FORMAT_KEY[f])}
            </button>
          ))}
        </div>
        <div className="form-field" data-tour="export-scope">
          <span>{t('export.scope')}</span>
          <ul className="export-tree">
            {root.map((node) => {
              const children = scenesOf(node.id)
              return (
                <li key={node.id}>
                  <label className="check-item">
                    <input
                      type="checkbox"
                      checked={checked(node.id)}
                      onChange={() => toggle([node.id, ...children.map((c) => c.id)])}
                    />
                    <span className="check-label">{node.title}</span>
                  </label>
                  {children.length > 0 && (
                    <ul>
                      {children.map((scene) => (
                        <li key={scene.id}>
                          <label className="check-item">
                            <input
                              type="checkbox"
                              checked={checked(scene.id)}
                              onChange={() => toggle([scene.id])}
                            />
                            <span className="check-label">{scene.title}</span>
                          </label>
                        </li>
                      ))}
                    </ul>
                  )}
                </li>
              )
            })}
          </ul>
        </div>
        <div className="form-field" data-tour="export-options">
          <span>{t('export.contains')}</span>
          <ul className="export-flags">
            {(Object.keys(OPTION_KEY) as Array<keyof typeof OPTION_KEY>).map((key) => (
              <li key={key}>
                <label className="check-item">
                  <input
                    type="checkbox"
                    checked={flags[key]}
                    onChange={() => setFlags((f) => ({ ...f, [key]: !f[key] }))}
                  />
                  <span className="check-label">{t(OPTION_KEY[key])}</span>
                </label>
              </li>
            ))}
          </ul>
        </div>
        <div className="row-actions modal-actions" data-tour="export-actions">
          <button type="button" onClick={onClose}>
            <X />
            {t('common.cancel')}
          </button>
          <button type="button" className="primary" disabled={busy} onClick={() => void submit()}>
            <Check />
            {t('export.action')}
          </button>
        </div>
      </div>
    </div>,
    document.body
  )
}
