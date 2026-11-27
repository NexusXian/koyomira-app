import { useEffect, useMemo, useState } from 'react'
import { CornerDownRight, Download, Pencil, Plus, Search, Trash2, Upload } from 'lucide-react'
import type { Snippet } from '../../../shared/types'
import { countWords } from '../../../shared/wordCount'
import { useSnippets } from '../stores/snippets'
import { useT } from '../stores/settings'
import { useWorkspace } from '../stores/workspace'
import { PanelSection } from './PanelSection'
import { SnippetDialog } from './SnippetDialog'

/** Reusable script blocks: save the scene (or picked lines), then insert copies anywhere. */
export function SnippetPanel(): React.JSX.Element | null {
  const t = useT()
  const projectId = useWorkspace((s) => s.activeProjectId)
  const activeChapterId = useWorkspace((s) => s.activeChapterId)
  const lines = useWorkspace((s) => s.lines)
  const snippets = useSnippets((s) => s.snippets)
  const load = useSnippets((s) => s.load)
  const create = useSnippets((s) => s.create)
  const update = useSnippets((s) => s.update)
  const remove = useSnippets((s) => s.remove)
  const insert = useSnippets((s) => s.insert)
  const importFromFile = useSnippets((s) => s.importFromFile)
  const exportToFile = useSnippets((s) => s.exportToFile)
  const [query, setQuery] = useState('')
  const [creating, setCreating] = useState(false)
  const [editing, setEditing] = useState<Snippet | null>(null)

  useEffect(() => {
    if (projectId) void load(projectId)
  }, [projectId, load])

  const shown = useMemo(() => {
    const q = query.trim().toLowerCase()
    return snippets.filter(
      (s) => !q || s.name.toLowerCase().includes(q) || s.category.toLowerCase().includes(q)
    )
  }, [snippets, query])

  if (!projectId) return null

  return (
    <PanelSection
      id="snippets"
      className="snippets-panel"
      tour="snippet-panel"
      title={t('snippet.heading')}
      actions={
        <>
          <button
            className="icon-btn"
            title={t('snippet.newFromScene')}
            disabled={!activeChapterId || lines.length === 0}
            onClick={() => setCreating(true)}
          >
            <Plus />
          </button>
          <button
            className="icon-btn"
            title={t('snippet.import')}
            onClick={() => void importFromFile()}
          >
            <Upload />
          </button>
          <button
            className="icon-btn"
            title={t('snippet.export')}
            disabled={snippets.length === 0}
            onClick={() => void exportToFile()}
          >
            <Download />
          </button>
        </>
      }
    >
      <div className="snippet-search">
        <Search />
        <input
          value={query}
          placeholder={t('snippet.search')}
          onChange={(e) => setQuery(e.target.value)}
        />
      </div>
      {snippets.length === 0 ? (
        <p className="muted">{t('snippet.empty')}</p>
      ) : shown.length === 0 ? (
        <p className="muted">{t('snippet.noMatch')}</p>
      ) : (
        <ul className="snippet-list">
          {shown.map((snippet) => (
            <li key={snippet.id} className="snippet-card">
              <button
                type="button"
                className="snippet-insert"
                title={t('snippet.insert')}
                disabled={!activeChapterId}
                onClick={() => void insert(snippet)}
              >
                <span className="snippet-name">{snippet.name}</span>
                <span className="snippet-meta">
                  {snippet.category || t('snippet.uncategorized')} ·{' '}
                  {t('common.words', { n: countWords(snippet.lines) })}
                </span>
                <CornerDownRight />
              </button>
              <span className="snippet-actions">
                <button
                  className="icon-btn"
                  title={t('common.edit')}
                  aria-label={t('common.edit')}
                  onClick={() => setEditing(snippet)}
                >
                  <Pencil />
                </button>
                <button
                  className="icon-btn danger"
                  title={t('common.delete')}
                  aria-label={t('common.delete')}
                  onClick={() => {
                    if (window.confirm(t('snippet.confirmDelete', { name: snippet.name }))) {
                      void remove(snippet.id)
                    }
                  }}
                >
                  <Trash2 />
                </button>
              </span>
            </li>
          ))}
        </ul>
      )}
      {creating && activeChapterId && (
        <SnippetDialog
          title={t('snippet.newFromScene')}
          count={lines.length}
          onClose={() => setCreating(false)}
          onSave={async (input) => {
            const ok = await create({ ...input, lines: structuredClone(lines) })
            if (ok) setCreating(false)
          }}
        />
      )}
      {editing && (
        <SnippetDialog
          title={t('snippet.edit')}
          initial={{ name: editing.name, category: editing.category }}
          count={editing.lines.length}
          onClose={() => setEditing(null)}
          onSave={async (input) => {
            const ok = await update(editing.id, { ...input, lines: editing.lines })
            if (ok) setEditing(null)
          }}
        />
      )}
    </PanelSection>
  )
}
