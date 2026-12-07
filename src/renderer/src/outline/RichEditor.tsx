import { useEffect, useRef } from 'react'
import { EditorContent, useEditor, useEditorState, type Editor } from '@tiptap/react'
import StarterKit from '@tiptap/starter-kit'
import { Markdown } from '@tiptap/markdown'
import { TaskItem, TaskList } from '@tiptap/extension-list'
import { Placeholder } from '@tiptap/extensions'
import {
  Bold,
  Heading1,
  Heading2,
  Heading3,
  Italic,
  List,
  ListOrdered,
  ListTodo,
  Minus,
  Quote,
  Redo2,
  SquareCode,
  Strikethrough,
  Undo2,
  type LucideIcon
} from 'lucide-react'
import type { MessageKey } from '../../../shared/messages'
import { askTarget, type AskTarget } from '../ai/assistant'
import { useT } from '../stores/settings'

interface Props {
  value: string
  revision: number
  onChange(markdown: string): void
  onAskTarget(target: AskTarget | null): void
}

/** The selected blocks as Markdown; null for a collapsed selection. */
function selectionTarget(editor: Editor): AskTarget | null {
  const { from, to } = editor.state.selection
  const { doc } = editor.state
  if (from === to || !editor.markdown) return null
  const start = doc.resolve(from)
  const end = doc.resolve(to)
  // Whole top-level blocks, so the Markdown keeps its headings and lists.
  const blocks = doc.slice(
    start.depth ? start.before(1) : from,
    end.depth ? end.after(1) : to
  ).content
  if (!blocks.content.length) return null
  return askTarget(
    editor.markdown.serialize({
      type: 'doc',
      content: blocks.content.map((node) => node.toJSON())
    })
  )
}

/** WYSIWYG editor that reads and writes Markdown, so users never have to type the syntax. */
export function RichEditor({ value, revision, onChange, onAskTarget }: Props): React.JSX.Element {
  const t = useT()
  const onChangeRef = useRef(onChange)
  useEffect(() => {
    onChangeRef.current = onChange
  })
  const askRef = useRef(onAskTarget)
  useEffect(() => {
    askRef.current = onAskTarget
  })
  useEffect(() => () => askRef.current(null), [])

  const editor = useEditor({
    extensions: [
      StarterKit.configure({ link: { openOnClick: false } }),
      TaskList,
      TaskItem.configure({ nested: true }),
      Markdown,
      Placeholder.configure({ placeholder: t('outline.placeholder') })
    ],
    content: value,
    contentType: 'markdown',
    onUpdate: ({ editor }) => onChangeRef.current(editor.getMarkdown()),
    onSelectionUpdate: ({ editor }) => askRef.current(selectionTarget(editor))
  })

  // Content changed outside this view (project switch): replace without firing onUpdate.
  const lastRevision = useRef(revision)
  useEffect(() => {
    if (revision === lastRevision.current) return
    lastRevision.current = revision
    editor.commands.setContent(value, { contentType: 'markdown', emitUpdate: false })
  }, [editor, revision, value])

  return (
    <div className="outline-rich">
      <Toolbar editor={editor} />
      <EditorContent editor={editor} className="outline-rich-body" />
    </div>
  )
}

interface ToolDef {
  key: string
  icon: LucideIcon
  title: MessageKey
  vars?: Record<string, number>
  run(e: Editor): void
  active?(e: Editor): boolean
}

const TOOLS: Array<ToolDef | 'sep'> = [
  ...[1, 2, 3].map((level): ToolDef => ({
    key: `h${level}`,
    icon: [Heading1, Heading2, Heading3][level - 1],
    title: 'outline.tool.heading',
    vars: { n: level },
    run: (e) =>
      e
        .chain()
        .focus()
        .toggleHeading({ level: level as 1 | 2 | 3 })
        .run(),
    active: (e) => e.isActive('heading', { level })
  })),
  'sep',
  {
    key: 'bold',
    icon: Bold,
    title: 'outline.tool.bold',
    run: (e) => e.chain().focus().toggleBold().run(),
    active: (e) => e.isActive('bold')
  },
  {
    key: 'italic',
    icon: Italic,
    title: 'outline.tool.italic',
    run: (e) => e.chain().focus().toggleItalic().run(),
    active: (e) => e.isActive('italic')
  },
  {
    key: 'strike',
    icon: Strikethrough,
    title: 'outline.tool.strike',
    run: (e) => e.chain().focus().toggleStrike().run(),
    active: (e) => e.isActive('strike')
  },
  'sep',
  {
    key: 'bullet',
    icon: List,
    title: 'outline.tool.bulletList',
    run: (e) => e.chain().focus().toggleBulletList().run(),
    active: (e) => e.isActive('bulletList')
  },
  {
    key: 'ordered',
    icon: ListOrdered,
    title: 'outline.tool.orderedList',
    run: (e) => e.chain().focus().toggleOrderedList().run(),
    active: (e) => e.isActive('orderedList')
  },
  {
    key: 'task',
    icon: ListTodo,
    title: 'outline.tool.taskList',
    run: (e) => e.chain().focus().toggleTaskList().run(),
    active: (e) => e.isActive('taskList')
  },
  'sep',
  {
    key: 'quote',
    icon: Quote,
    title: 'outline.tool.quote',
    run: (e) => e.chain().focus().toggleBlockquote().run(),
    active: (e) => e.isActive('blockquote')
  },
  {
    key: 'code',
    icon: SquareCode,
    title: 'outline.tool.codeBlock',
    run: (e) => e.chain().focus().toggleCodeBlock().run(),
    active: (e) => e.isActive('codeBlock')
  },
  {
    key: 'hr',
    icon: Minus,
    title: 'outline.tool.divider',
    run: (e) => e.chain().focus().setHorizontalRule().run()
  },
  'sep',
  {
    key: 'undo',
    icon: Undo2,
    title: 'outline.tool.undo',
    run: (e) => e.chain().focus().undo().run()
  },
  {
    key: 'redo',
    icon: Redo2,
    title: 'outline.tool.redo',
    run: (e) => e.chain().focus().redo().run()
  }
]

function Toolbar({ editor }: { editor: Editor }): React.JSX.Element {
  const t = useT()
  const active = useEditorState({
    editor,
    selector: ({ editor: e }) =>
      TOOLS.map((tool) => (tool !== 'sep' && tool.active ? tool.active(e) : false))
  })

  return (
    <div className="outline-toolbar" role="toolbar">
      {TOOLS.map((tool, i) =>
        tool === 'sep' ? (
          <span key={`sep-${i}`} className="toolbar-sep" />
        ) : (
          <button
            key={tool.key}
            type="button"
            className={`tool-btn ${active[i] ? 'active' : ''}`}
            title={t(tool.title, tool.vars)}
            aria-label={t(tool.title, tool.vars)}
            aria-pressed={tool.active ? active[i] : undefined}
            onMouseDown={(e) => e.preventDefault()}
            onClick={() => tool.run(editor)}
          >
            <tool.icon />
          </button>
        )
      )}
    </div>
  )
}
