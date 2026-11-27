import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import {
  BookMarked,
  CalendarClock,
  ChartColumn,
  Download,
  FilePlus2,
  FolderOpen,
  GitBranch,
  LayoutGrid,
  ListTree,
  Maximize2,
  Moon,
  Search,
  Settings,
  Sparkles,
  SunMoon,
  Workflow,
  X,
  type LucideIcon
} from 'lucide-react'
import type { Chapter, ID } from '../../../shared/types'
import type { MessageKey } from '../../../shared/messages'
import { useLayout } from '../stores/layout'
import { useNav, type Page } from '../stores/nav'
import { usePalette } from '../stores/palette'
import { recentScenes } from '../stores/recent'
import { useSettings, useT } from '../stores/settings'
import { promptNewProject, useWorkspace } from '../stores/workspace'

const darkQuery = window.matchMedia('(prefers-color-scheme: dark)')

const PAGES: Array<{ page: Page; key: MessageKey; icon: LucideIcon }> = [
  { page: 'script', key: 'palette.script', icon: FilePlus2 },
  { page: 'outline', key: 'outline.open', icon: ListTree },
  { page: 'flow', key: 'flow.open', icon: Workflow },
  { page: 'board', key: 'board.open', icon: LayoutGrid },
  { page: 'lint', key: 'lint.open', icon: Sparkles },
  { page: 'terms', key: 'term.open', icon: BookMarked },
  { page: 'threads', key: 'thread.open', icon: GitBranch },
  { page: 'timeline', key: 'timeline.open', icon: CalendarClock },
  { page: 'stats', key: 'stats.open', icon: ChartColumn },
  { page: 'settings', key: 'settings.open', icon: Settings }
]

interface Item {
  id: string
  label: string
  hint?: string
  icon: LucideIcon
  run(): void
}

/** Cmd/Ctrl+K palette: jump to scenes, switch pages and run the common actions. */
export function CommandPalette(): React.JSX.Element | null {
  const t = useT()
  const open = usePalette((s) => s.open)
  const show = usePalette((s) => s.show)
  const chapters = useWorkspace((s) => s.chapters)
  const activeProjectId = useWorkspace((s) => s.activeProjectId)
  const openChapter = useWorkspace((s) => s.openChapter)
  const setPage = useNav((s) => s.setPage)
  const [query, setQuery] = useState('')
  const [active, setActive] = useState(0)
  const inputRef = useRef<HTMLInputElement>(null)

  const goScene = useCallback(
    (id: ID): void => {
      setPage('script')
      void openChapter(id)
      show(false)
    },
    [openChapter, setPage, show]
  )

  const recent = useMemo(() => {
    if (!activeProjectId) return []
    const ids = recentScenes(activeProjectId)
    return ids
      .map((id) => chapters.find((c) => c.id === id && c.kind === 'scene'))
      .filter((c): c is Chapter => Boolean(c))
  }, [activeProjectId, chapters])

  const scenes = useMemo(() => chapters.filter((c) => c.kind === 'scene'), [chapters])

  const actions = useMemo<Item[]>(() => {
    const items: Item[] = []
    if (activeProjectId) {
      const recentIds = new Set(recent.map((c) => c.id))
      for (const c of recent) {
        items.push({
          id: `recent:${c.id}`,
          label: c.title,
          hint: t('palette.recent'),
          icon: FolderOpen,
          run: () => goScene(c.id)
        })
      }
      for (const chapter of scenes) {
        if (recentIds.has(chapter.id)) continue
        items.push({
          id: `scene:${chapter.id}`,
          label: chapter.title,
          hint: t('palette.scene'),
          icon: FolderOpen,
          run: () => goScene(chapter.id)
        })
      }
    }
    for (const { page, key, icon } of PAGES) {
      items.push({
        id: `page:${page}`,
        label: t(key),
        hint: t('palette.page'),
        icon,
        run: () => {
          useLayout.getState().setFocusMode(false)
          setPage(page)
          show(false)
        }
      })
    }
    items.push({
      id: 'project:new',
      label: t('project.new'),
      icon: FilePlus2,
      run: () => {
        show(false)
        void promptNewProject().then((ok) => ok && setPage('script'))
      }
    })
    items.push({
      id: 'project:import',
      label: t('project.import'),
      icon: FolderOpen,
      run: () => {
        show(false)
        void useWorkspace
          .getState()
          .importProject()
          .then((ok) => ok && setPage('script'))
      }
    })
    if (activeProjectId) {
      items.push({
        id: 'project:export',
        label: t('project.export'),
        icon: Download,
        run: () => {
          show(false)
          void useWorkspace.getState().exportProject(activeProjectId)
        }
      })
    }
    items.push({
      id: 'app:save',
      label: t('menu.save'),
      icon: Download,
      run: () => {
        show(false)
        void useWorkspace.getState().flush()
      }
    })
    items.push({
      id: 'app:focus',
      label: t('focus.enter'),
      icon: Maximize2,
      run: () => {
        setPage('script')
        useLayout.getState().setFocusMode(true)
        show(false)
      }
    })
    items.push({
      id: 'app:theme',
      label: t('settings.toggleTheme'),
      icon: darkQuery.matches ? SunMoon : Moon,
      run: () => {
        show(false)
        void useSettings.getState().update({ theme: darkQuery.matches ? 'light' : 'dark' })
      }
    })
    items.push({
      id: 'app:fullscreen',
      label: t('focus.fullscreen'),
      icon: Maximize2,
      run: () => {
        show(false)
        void window.api.app.toggleFullScreen()
      }
    })
    return items
  }, [activeProjectId, goScene, recent, scenes, setPage, show, t])

  const results = useMemo(() => {
    const q = query.trim().toLowerCase()
    if (!q) return actions
    return actions.filter(
      (item) => item.label.toLowerCase().includes(q) || (item.hint ?? '').toLowerCase().includes(q)
    )
  }, [actions, query])

  const index = Math.min(active, Math.max(0, results.length - 1))

  useEffect(() => {
    if (!open) return
    const onKey = (e: KeyboardEvent): void => {
      if (e.key === 'Escape') {
        e.preventDefault()
        show(false)
      } else if (e.key === 'ArrowDown') {
        e.preventDefault()
        setActive((i) => (results.length ? (i + 1) % results.length : 0))
      } else if (e.key === 'ArrowUp') {
        e.preventDefault()
        setActive((i) => (results.length ? (i - 1 + results.length) % results.length : 0))
      } else if (e.key === 'Enter') {
        e.preventDefault()
        results[index]?.run()
      }
    }
    window.addEventListener('keydown', onKey, true)
    return () => window.removeEventListener('keydown', onKey, true)
  }, [index, open, results, show])

  if (!open) return null

  return createPortal(
    <div className="modal-backdrop palette-backdrop" onMouseDown={() => show(false)}>
      <div
        className="palette"
        role="dialog"
        aria-label={t('palette.title')}
        onMouseDown={(e) => e.stopPropagation()}
      >
        <div className="palette-search">
          <Search />
          <input
            ref={inputRef}
            autoFocus
            value={query}
            placeholder={t('palette.placeholder')}
            onChange={(e) => {
              setQuery(e.target.value)
              setActive(0)
            }}
          />
          <button className="icon-btn" onClick={() => show(false)} aria-label={t('common.close')}>
            <X />
          </button>
        </div>
        <ul className="palette-list" role="listbox">
          {results.map((item, i) => {
            const Icon = item.icon
            return (
              <li
                key={item.id}
                role="option"
                aria-selected={i === index}
                className={i === index ? 'active' : ''}
                onMouseEnter={() => setActive(i)}
                onMouseDown={(e) => {
                  e.preventDefault()
                  item.run()
                }}
              >
                <Icon />
                <span className="palette-label">{item.label}</span>
                {item.hint && <span className="palette-hint">{item.hint}</span>}
              </li>
            )
          })}
          {results.length === 0 && <li className="palette-empty">{t('palette.noResults')}</li>}
        </ul>
      </div>
    </div>,
    document.body
  )
}
