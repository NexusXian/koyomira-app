import { Plus, Sparkles, Trash2 } from 'lucide-react'
import { useMemo, useState } from 'react'
import { askAI, askTarget } from '../ai/assistant'
import { useT } from '../stores/settings'
import {
  countDescendants,
  createChild,
  locate,
  parseOutline,
  serializeNode,
  serializeOutline,
  type OutlineNode,
  type OutlineTree
} from './model'

interface Props {
  value: string
  projectTitle: string
  onChange(markdown: string): void
}

type Drag = { type: 'card'; id: string } | { type: 'column'; id: string } | null
type DropTarget = { columnId: string; index: number } | null

/** Top-level sections are columns, their children are cards. */
export function Board({ value, projectTitle, onChange }: Props): React.JSX.Element {
  const t = useT()
  const tree = useMemo(() => parseOutline(value, projectTitle), [value, projectTitle])
  const [drag, setDrag] = useState<Drag>(null)
  const [drop, setDrop] = useState<DropTarget>(null)
  const [columnDrop, setColumnDrop] = useState<number | null>(null)
  const [editing, setEditing] = useState<string | null>(null)

  const mutate = (fn: (copy: OutlineTree) => void): void => {
    const copy = structuredClone(tree)
    fn(copy)
    onChange(serializeOutline(copy))
  }

  const addColumn = (): void =>
    mutate(({ root }) => {
      root.children.push(createChild(root, t('outline.board.newColumn')))
    })

  const addCard = (columnId: string): void =>
    mutate(({ root }) => {
      const column = locate(root, columnId)?.node
      if (column) column.children.push(createChild(column, t('outline.board.newCard')))
    })

  const patch = (id: string, change: Partial<OutlineNode>): void =>
    mutate(({ root }) => {
      const node = locate(root, id)?.node
      if (node) Object.assign(node, change)
    })

  const remove = (node: OutlineNode): void => {
    const n = countDescendants(node)
    if (n > 0 && !window.confirm(t('outline.board.confirmDelete', { name: node.title, n }))) return
    mutate(({ root }) => {
      const found = locate(root, node.id)
      if (found?.parent)
        found.parent.children = found.parent.children.filter((c) => c.id !== node.id)
    })
  }

  const moveCard = (cardId: string, target: NonNullable<DropTarget>): void =>
    mutate(({ root }) => {
      const from = locate(root, cardId)
      const column = locate(root, target.columnId)?.node
      if (!from?.parent || !column) return
      let index = target.index
      const oldIndex = from.parent.children.indexOf(from.node)
      if (from.parent === column && oldIndex < index) index--
      from.parent.children.splice(oldIndex, 1)
      // A card keeps its own kind; headings dropped under a list item would be lost as plain text.
      if (column.kind === 'item' && from.node.kind === 'heading') demote(from.node)
      column.children.splice(index, 0, from.node)
    })

  const moveColumn = (columnId: string, index: number): void =>
    mutate(({ root }) => {
      const old = root.children.findIndex((c) => c.id === columnId)
      if (old < 0) return
      const [column] = root.children.splice(old, 1)
      root.children.splice(old < index ? index - 1 : index, 0, column)
    })

  const endDrag = (): void => {
    setDrag(null)
    setDrop(null)
    setColumnDrop(null)
  }

  const columns = tree.root.children
  return (
    <div className="outline-board">
      {columns.length === 0 && <p className="muted board-empty">{t('outline.board.empty')}</p>}
      {columns.map((column, ci) => (
        <section
          key={column.id}
          className={`board-column ${drag?.type === 'column' && columnDrop === ci ? 'drop-before' : ''} ${
            drag?.type === 'column' && columnDrop === ci + 1 && ci === columns.length - 1
              ? 'drop-after'
              : ''
          }`}
          onDragOver={(e) => {
            if (drag?.type !== 'column') return
            e.preventDefault()
            const r = e.currentTarget.getBoundingClientRect()
            setColumnDrop(e.clientX < r.left + r.width / 2 ? ci : ci + 1)
          }}
          onDrop={(e) => {
            if (drag?.type !== 'column' || columnDrop === null) return
            e.preventDefault()
            moveColumn(drag.id, columnDrop)
            endDrag()
          }}
        >
          <header
            className="board-column-head"
            draggable={editing !== column.id}
            onDragStart={(e) => {
              e.dataTransfer.effectAllowed = 'move'
              setDrag({ type: 'column', id: column.id })
            }}
            onDragEnd={endDrag}
          >
            <InlineTitle
              node={column}
              editing={editing === column.id}
              onEdit={() => setEditing(column.id)}
              onDone={(title) => {
                setEditing(null)
                if (title !== null && title !== column.title) patch(column.id, { title })
              }}
            />
            <span className="board-count">{column.children.length}</span>
            <AskButton node={column} />
            <button
              className="icon-btn danger"
              title={t('common.delete')}
              aria-label={t('common.delete')}
              onClick={() => remove(column)}
            >
              <Trash2 />
            </button>
          </header>
          <ol
            className="board-cards"
            onDragOver={(e) => {
              if (drag?.type !== 'card') return
              e.preventDefault()
              e.stopPropagation()
              setDrop({ columnId: column.id, index: dropIndex(e) })
            }}
            onDrop={(e) => {
              if (drag?.type !== 'card' || !drop) return
              e.preventDefault()
              e.stopPropagation()
              moveCard(drag.id, drop)
              endDrag()
            }}
          >
            {column.children.map((card, i) => (
              <Card
                key={card.id}
                card={card}
                dropBefore={
                  drag?.type === 'card' && drop?.columnId === column.id && drop.index === i
                }
                dragging={drag?.type === 'card' && drag.id === card.id}
                editing={editing === card.id}
                onEdit={() => setEditing(card.id)}
                onDone={(change) => {
                  setEditing(null)
                  if (change) patch(card.id, change)
                }}
                onToggle={() => patch(card.id, { checked: !card.checked })}
                onRemove={() => remove(card)}
                onDragStart={() => setDrag({ type: 'card', id: card.id })}
                onDragEnd={endDrag}
              />
            ))}
            {drag?.type === 'card' &&
              drop?.columnId === column.id &&
              drop.index === column.children.length && <li className="board-drop-line" />}
          </ol>
          <button className="ghost board-add" onClick={() => addCard(column.id)}>
            <Plus />
            {t('outline.board.addCard')}
          </button>
        </section>
      ))}
      <button className="ghost board-add-column" onClick={addColumn}>
        <Plus />
        {t('outline.board.addColumn')}
      </button>
    </div>
  )
}

function demote(node: OutlineNode): void {
  node.kind = 'item'
  node.depth = undefined
  node.children.forEach(demote)
}

function dropIndex(e: React.DragEvent<HTMLElement>): number {
  const cards = [...e.currentTarget.querySelectorAll<HTMLElement>(':scope > .board-card')]
  const i = cards.findIndex((c) => {
    const r = c.getBoundingClientRect()
    return e.clientY < r.top + r.height / 2
  })
  return i < 0 ? cards.length : i
}

/** Opens the AI chat with the node quoted into the next message. */
function AskButton({ node }: { node: OutlineNode }): React.JSX.Element {
  const t = useT()
  const label = t('outline.askAINode', { name: node.title || '—' })
  return (
    <button
      type="button"
      className="icon-btn board-ask"
      title={label}
      aria-label={label}
      onClick={() => askAI(askTarget(serializeNode(node)))}
    >
      <Sparkles />
    </button>
  )
}

interface TitleProps {
  node: OutlineNode
  editing: boolean
  onEdit(): void
  onDone(title: string | null): void
}

function InlineTitle({ node, editing, onEdit, onDone }: TitleProps): React.JSX.Element {
  const t = useT()
  if (!editing) {
    return (
      <span className="board-title" title={t('outline.board.editHint')} onDoubleClick={onEdit}>
        {node.title || '—'}
      </span>
    )
  }
  return (
    <input
      className="board-title-input"
      defaultValue={node.title}
      autoFocus
      onFocus={(e) => e.currentTarget.select()}
      onBlur={(e) => onDone(e.currentTarget.value.trim() || node.title)}
      onKeyDown={(e) => {
        if (e.key === 'Enter') e.currentTarget.blur()
        if (e.key === 'Escape') onDone(null)
      }}
    />
  )
}

interface CardProps {
  card: OutlineNode
  dropBefore: boolean
  dragging: boolean
  editing: boolean
  onEdit(): void
  onDone(change: Partial<OutlineNode> | null): void
  onToggle(): void
  onRemove(): void
  onDragStart(): void
  onDragEnd(): void
}

function Card(props: CardProps): React.JSX.Element {
  const { card, dropBefore, dragging, editing, onEdit, onDone, onToggle, onRemove } = props
  const t = useT()
  const [title, setTitle] = useState(card.title)
  const [body, setBody] = useState(card.body)

  const commit = (): void => {
    const next = { title: title.trim() || card.title, body: body.trim() }
    onDone(next.title !== card.title || next.body !== card.body ? next : null)
  }

  return (
    <>
      {dropBefore && <li className="board-drop-line" />}
      <li
        className={`board-card ${dragging ? 'dragging' : ''} ${card.checked ? 'done' : ''}`}
        draggable={!editing}
        onDragStart={(e) => {
          e.stopPropagation()
          e.dataTransfer.effectAllowed = 'move'
          props.onDragStart()
        }}
        onDragEnd={props.onDragEnd}
        onDoubleClick={() => {
          if (editing) return
          setTitle(card.title)
          setBody(card.body)
          onEdit()
        }}
        title={editing ? undefined : t('outline.board.editHint')}
      >
        {editing ? (
          <div
            className="board-card-edit"
            onBlur={(e) => {
              if (!e.currentTarget.contains(e.relatedTarget as Node)) commit()
            }}
            onKeyDown={(e) => {
              if (e.key === 'Escape') onDone(null)
              if (e.key === 'Enter' && (e.metaKey || e.ctrlKey)) commit()
            }}
          >
            <input value={title} autoFocus onChange={(e) => setTitle(e.target.value)} />
            <textarea
              value={body}
              rows={4}
              placeholder={t('outline.board.bodyPlaceholder')}
              onChange={(e) => setBody(e.target.value)}
            />
          </div>
        ) : (
          <>
            <div className="board-card-head">
              {card.checked !== undefined && (
                <input type="checkbox" checked={card.checked} onChange={onToggle} />
              )}
              <span className="board-card-title">{card.title || '—'}</span>
              <AskButton node={card} />
              <button
                className="icon-btn danger board-card-delete"
                title={t('common.delete')}
                aria-label={t('common.delete')}
                onClick={onRemove}
              >
                <Trash2 />
              </button>
            </div>
            {card.body && <p className="board-card-body">{card.body}</p>}
            {card.children.length > 0 && (
              <span className="board-card-meta">
                {t('outline.board.children', { n: countDescendants(card) })}
              </span>
            )}
          </>
        )}
      </li>
    </>
  )
}
