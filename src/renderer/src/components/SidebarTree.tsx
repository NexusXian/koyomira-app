import {
  ArrowDown,
  ArrowUp,
  BookOpen,
  ChevronRight,
  FileText,
  Flag,
  GitBranch,
  Pencil,
  Plus,
  Route,
  Trash2
} from 'lucide-react'
import { ENDING_COLORS } from '../utils/branching'
import { useMemo } from 'react'
import type { Chapter, ChapterKind, ID } from '../../../shared/types'
import { useLayout } from '../stores/layout'
import { useWorkspace } from '../stores/workspace'
import { askText } from '../stores/prompt'
import { useT } from '../stores/settings'

const CHILD_KINDS: Record<ChapterKind, ChapterKind[]> = {
  chapter: ['scene'],
  scene: []
}

export function SidebarTree({ onOpen }: { onOpen(): void }): React.JSX.Element {
  const t = useT()
  const chapters = useWorkspace((s) => s.chapters)
  const createChapter = useWorkspace((s) => s.createChapter)
  const branchDiff = useWorkspace((s) => (s.activeBranchId ? s.branchDiff : null))
  const branchChanged = useMemo(
    () =>
      new Set(
        (branchDiff?.scenes ?? []).filter((scene) => scene.changed).map((scene) => scene.chapterId)
      ),
    [branchDiff]
  )

  const { children, totalWords } = useMemo(() => {
    const map = new Map<ID | null, Chapter[]>()
    for (const c of chapters) {
      const list = map.get(c.parentId) ?? []
      list.push(c)
      map.set(c.parentId, list)
    }
    for (const list of map.values()) list.sort((a, b) => a.orderIndex - b.orderIndex)
    return { children: map, totalWords: chapters.reduce((n, c) => n + c.wordCount, 0) }
  }, [chapters])

  const add = async (kind: ChapterKind, parentId: ID | null): Promise<void> => {
    const title = await askText(t('tree.newPrompt', { kind: t(`kind.${kind}`) }))
    if (title) {
      await createChapter({ kind, parentId, title })
      if (parentId && useLayout.getState().folded.includes(parentId)) {
        useLayout.getState().toggleFolded(parentId)
      }
      onOpen()
    }
  }

  return (
    <section className="side-section grow" data-tour="chapter-tree">
      <div className="side-heading">
        <span>{t('tree.heading', { n: totalWords })}</span>
        <span className="row-actions always">
          {(['chapter', 'scene'] as const).map((k) => (
            <button
              key={k}
              className="icon-btn add-chip"
              onClick={() => void add(k, null)}
              title={t('tree.new', { kind: t(`kind.${k}`) })}
            >
              <Plus />
              {t(`kind.${k}`)}
            </button>
          ))}
        </span>
      </div>
      {chapters.length === 0 && <p className="muted">{t('tree.empty')}</p>}
      <ul className="tree">
        {(children.get(null) ?? []).map((node, i, list) => (
          <TreeNode
            key={node.id}
            node={node}
            childrenMap={children}
            isFirst={i === 0}
            isLast={i === list.length - 1}
            onAdd={add}
            onOpen={onOpen}
            branchChanged={branchChanged}
          />
        ))}
      </ul>
    </section>
  )
}

interface NodeProps {
  node: Chapter
  childrenMap: Map<ID | null, Chapter[]>
  isFirst: boolean
  isLast: boolean
  branchChanged: ReadonlySet<ID>
  onAdd: (kind: ChapterKind, parentId: ID) => Promise<void>
  onOpen(): void
}

function TreeNode({
  node,
  childrenMap,
  isFirst,
  isLast,
  branchChanged,
  onAdd,
  onOpen
}: NodeProps): React.JSX.Element {
  const t = useT()
  const activeChapterId = useWorkspace((s) => s.activeChapterId)
  const openChapter = useWorkspace((s) => s.openChapter)
  const renameChapter = useWorkspace((s) => s.renameChapter)
  const moveChapter = useWorkspace((s) => s.moveChapter)
  const removeChapter = useWorkspace((s) => s.removeChapter)
  const folded = useLayout((s) => s.folded.includes(node.id))
  const toggleFolded = useLayout((s) => s.toggleFolded)

  const isScene = node.kind === 'scene'
  const children = childrenMap.get(node.id) ?? []
  const words = node.wordCount + children.reduce((n, c) => n + c.wordCount, 0)
  const isBranchChanged = isScene && branchChanged.has(node.id)
  const toggleLabel = t(folded ? 'tree.expand' : 'tree.fold', { name: node.title })
  return (
    <li>
      <div className={`tree-node ${node.kind} ${activeChapterId === node.id ? 'active' : ''}`}>
        {isScene ? (
          <span className="tree-twist" />
        ) : (
          <button
            className="tree-twist"
            onClick={() => toggleFolded(node.id)}
            aria-expanded={!folded}
            aria-label={toggleLabel}
            title={toggleLabel}
          >
            <ChevronRight />
          </button>
        )}
        <button
          className="tree-title"
          onClick={() => {
            if (isScene) {
              onOpen()
              void openChapter(node.id)
            } else {
              toggleFolded(node.id)
            }
          }}
          title={isScene ? t('tree.open') : toggleLabel}
        >
          <KindIcon kind={node.kind} />
          <span className="tree-text">{node.title}</span>
          {isScene && node.status !== 'planned' && (
            <span
              className={`status-dot ${node.status}`}
              title={t(`status.${node.status}`)}
              aria-label={t(`status.${node.status}`)}
            />
          )}
          {node.routeName && (
            <span
              className="tree-marker route"
              title={t('marker.routeTitle', { name: node.routeName })}
            >
              <Route />
            </span>
          )}
          {isBranchChanged && (
            <span
              className="tree-marker branch"
              title={t('branch.modifiedMarker')}
              aria-label={t('branch.modifiedMarker')}
            >
              <GitBranch />
            </span>
          )}
          {node.endingType && (
            <span
              className="tree-marker ending"
              style={{ color: ENDING_COLORS[node.endingType] }}
              title={node.endingName || t(`ending.${node.endingType}`)}
            >
              <Flag />
            </span>
          )}
          <span className="words">{words}</span>
        </button>
        <span className="row-actions">
          {CHILD_KINDS[node.kind].map((k) => (
            <button
              key={k}
              className="icon-btn"
              onClick={() => void onAdd(k, node.id)}
              title={t('tree.add', { kind: t(`kind.${k}`) })}
            >
              <Plus />
              {t(`kind.${k}`)}
            </button>
          ))}
          <button
            className="icon-btn"
            disabled={isFirst}
            onClick={() => void moveChapter(node.id, 'up')}
            title={t('tree.moveUp')}
            aria-label={t('tree.moveUp')}
          >
            <ArrowUp />
          </button>
          <button
            className="icon-btn"
            disabled={isLast}
            onClick={() => void moveChapter(node.id, 'down')}
            title={t('tree.moveDown')}
            aria-label={t('tree.moveDown')}
          >
            <ArrowDown />
          </button>
          <button
            className="icon-btn"
            onClick={async () => {
              const title = await askText(t('tree.namePrompt'), node.title)
              if (title) await renameChapter(node.id, title)
            }}
            title={t('common.rename')}
            aria-label={t('common.rename')}
          >
            <Pencil />
          </button>
          <button
            className="icon-btn danger"
            onClick={() => {
              if (window.confirm(t('tree.confirmDelete', { name: node.title }))) {
                void removeChapter(node.id)
              }
            }}
            title={t('common.delete')}
            aria-label={t('common.delete')}
          >
            <Trash2 />
          </button>
        </span>
      </div>
      {!folded && children.length > 0 && (
        <ul className="tree">
          {children.map((child, i) => (
            <TreeNode
              key={child.id}
              node={child}
              childrenMap={childrenMap}
              isFirst={i === 0}
              isLast={i === children.length - 1}
              branchChanged={branchChanged}
              onAdd={onAdd}
              onOpen={onOpen}
            />
          ))}
        </ul>
      )}
    </li>
  )
}

const KIND_ICON = { chapter: BookOpen, scene: FileText }

function KindIcon({ kind }: { kind: ChapterKind }): React.JSX.Element {
  const t = useT()
  const Icon = KIND_ICON[kind]
  return (
    <span className="kind" title={t(`kind.${kind}`)}>
      <Icon />
    </span>
  )
}
