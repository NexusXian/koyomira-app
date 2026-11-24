import { useMemo } from 'react'
import type { Chapter, ChapterKind, ID } from '../../../shared/types'
import { useWorkspace } from '../stores/workspace'
import { askText } from '../stores/prompt'
import { useT } from '../stores/settings'

const CHILD_KINDS: Record<ChapterKind, ChapterKind[]> = {
  volume: ['chapter', 'scene'],
  chapter: ['scene'],
  scene: []
}

export function SidebarTree({ onOpen }: { onOpen(): void }): React.JSX.Element {
  const t = useT()
  const chapters = useWorkspace((s) => s.chapters)
  const createChapter = useWorkspace((s) => s.createChapter)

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
      onOpen()
    }
  }

  return (
    <section className="side-section grow">
      <div className="side-heading">
        <span>{t('tree.heading', { n: totalWords })}</span>
        <span className="row-actions always">
          {(['volume', 'chapter', 'scene'] as const).map((k) => (
            <button
              key={k}
              className="icon-btn"
              onClick={() => void add(k, null)}
              title={t('tree.new', { kind: t(`kind.${k}`) })}
            >
              +{t(`kind.${k}`)}
            </button>
          ))}
        </span>
      </div>
      {chapters.length === 0 && <p className="muted">{t('tree.empty')}</p>}
      <TreeLevel parentId={null} childrenMap={children} onAdd={add} onOpen={onOpen} depth={0} />
    </section>
  )
}

interface LevelProps {
  parentId: ID | null
  childrenMap: Map<ID | null, Chapter[]>
  onAdd: (kind: ChapterKind, parentId: ID) => Promise<void>
  onOpen(): void
  depth: number
}

function TreeLevel({
  parentId,
  childrenMap,
  onAdd,
  onOpen,
  depth
}: LevelProps): React.JSX.Element | null {
  const nodes = childrenMap.get(parentId)
  if (!nodes?.length) return null
  return (
    <ul className="tree">
      {nodes.map((node, i) => (
        <li key={node.id}>
          <TreeNode
            node={node}
            words={sumWords(node.id, childrenMap) + node.wordCount}
            isFirst={i === 0}
            isLast={i === nodes.length - 1}
            onAdd={onAdd}
            onOpen={onOpen}
            depth={depth}
          />
          <TreeLevel
            parentId={node.id}
            childrenMap={childrenMap}
            onAdd={onAdd}
            onOpen={onOpen}
            depth={depth + 1}
          />
        </li>
      ))}
    </ul>
  )
}

interface NodeProps {
  node: Chapter
  words: number
  isFirst: boolean
  isLast: boolean
  onAdd: (kind: ChapterKind, parentId: ID) => Promise<void>
  onOpen(): void
  depth: number
}

function TreeNode({
  node,
  words,
  isFirst,
  isLast,
  onAdd,
  onOpen,
  depth
}: NodeProps): React.JSX.Element {
  const t = useT()
  const activeChapterId = useWorkspace((s) => s.activeChapterId)
  const openChapter = useWorkspace((s) => s.openChapter)
  const renameChapter = useWorkspace((s) => s.renameChapter)
  const moveChapter = useWorkspace((s) => s.moveChapter)
  const removeChapter = useWorkspace((s) => s.removeChapter)

  const isScene = node.kind === 'scene'
  return (
    <div
      className={`tree-node ${node.kind} ${activeChapterId === node.id ? 'active' : ''}`}
      style={{ paddingLeft: 6 + depth * 14 }}
    >
      <button
        className="tree-title"
        onClick={() => {
          if (!isScene) return
          onOpen()
          void openChapter(node.id)
        }}
        title={isScene ? t('tree.open') : undefined}
      >
        <span className="kind">{t(`kind.${node.kind}`)}</span>
        {node.title}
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
            +{t(`kind.${k}`)}
          </button>
        ))}
        <button
          className="icon-btn"
          disabled={isFirst}
          onClick={() => void moveChapter(node.id, 'up')}
          title={t('tree.moveUp')}
        >
          ↑
        </button>
        <button
          className="icon-btn"
          disabled={isLast}
          onClick={() => void moveChapter(node.id, 'down')}
          title={t('tree.moveDown')}
        >
          ↓
        </button>
        <button
          className="icon-btn"
          onClick={async () => {
            const title = await askText(t('tree.namePrompt'), node.title)
            if (title) await renameChapter(node.id, title)
          }}
          title={t('common.rename')}
        >
          ✎
        </button>
        <button
          className="icon-btn danger"
          onClick={() => {
            if (window.confirm(t('tree.confirmDelete', { name: node.title }))) {
              void removeChapter(node.id)
            }
          }}
          title={t('common.delete')}
        >
          ✕
        </button>
      </span>
    </div>
  )
}

function sumWords(id: ID, childrenMap: Map<ID | null, Chapter[]>): number {
  let total = 0
  for (const child of childrenMap.get(id) ?? [])
    total += child.wordCount + sumWords(child.id, childrenMap)
  return total
}
