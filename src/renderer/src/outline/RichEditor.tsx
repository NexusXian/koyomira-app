import { useEffect, useRef } from 'react'
import { EditorContent, useEditor, useEditorState, type Editor } from '@tiptap/react'
import StarterKit from '@tiptap/starter-kit'
import { Markdown } from '@tiptap/markdown'
import { TaskItem, TaskList } from '@tiptap/extension-list'
import { Placeholder } from '@tiptap/extensions'
import type { MessageKey } from '../../../shared/messages'
import { useT } from '../stores/settings'

interface Props {
  value: string
  revision: number
  onChange(markdown: string): void
}

/** WYSIWYG editor that reads and writes Markdown, so users never have to type the syntax. */
export function RichEditor({ value, revision, onChange }: Props): React.JSX.Element {
  const t = useT()
  const onChangeRef = useRef(onChange)
  useEffect(() => {
    onChangeRef.current = onChange
  })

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
    onUpdate: ({ editor }) => onChangeRef.current(editor.getMarkdown())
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
  label: string
  title: MessageKey
  vars?: Record<string, number>
  run(e: Editor): void
  active?(e: Editor): boolean
}

const TOOLS: Array<ToolDef | 'sep'> = [
  ...[1, 2, 3].map((level): ToolDef => ({
    key: `h${level}`,
    label: `H${level}`,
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
    label: 'B',
    title: 'outline.tool.bold',
    run: (e) => e.chain().focus().toggleBold().run(),
    active: (e) => e.isActive('bold')
  },
  {
    key: 'italic',
    label: 'I',
    title: 'outline.tool.italic',
    run: (e) => e.chain().focus().toggleItalic().run(),
    active: (e) => e.isActive('italic')
  },
  {
    key: 'strike',
    label: 'S',
    title: 'outline.tool.strike',
    run: (e) => e.chain().focus().toggleStrike().run(),
    active: (e) => e.isActive('strike')
  },
  'sep',
  {
    key: 'bullet',
    label: '•',
    title: 'outline.tool.bulletList',
    run: (e) => e.chain().focus().toggleBulletList().run(),
    active: (e) => e.isActive('bulletList')
  },
  {
    key: 'ordered',
    label: '1.',
    title: 'outline.tool.orderedList',
    run: (e) => e.chain().focus().toggleOrderedList().run(),
    active: (e) => e.isActive('orderedList')
  },
  {
    key: 'task',
    label: '☑',
    title: 'outline.tool.taskList',
    run: (e) => e.chain().focus().toggleTaskList().run(),
    active: (e) => e.isActive('taskList')
  },
  'sep',
  {
    key: 'quote',
    label: '❝',
    title: 'outline.tool.quote',
    run: (e) => e.chain().focus().toggleBlockquote().run(),
    active: (e) => e.isActive('blockquote')
  },
  {
    key: 'code',
    label: '</>',
    title: 'outline.tool.codeBlock',
    run: (e) => e.chain().focus().toggleCodeBlock().run(),
    active: (e) => e.isActive('codeBlock')
  },
  {
    key: 'hr',
    label: '―',
    title: 'outline.tool.divider',
    run: (e) => e.chain().focus().setHorizontalRule().run()
  },
  'sep',
  {
    key: 'undo',
    label: '↶',
    title: 'outline.tool.undo',
    run: (e) => e.chain().focus().undo().run()
  },
  {
    key: 'redo',
    label: '↷',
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
            aria-pressed={tool.active ? active[i] : undefined}
            onMouseDown={(e) => e.preventDefault()}
            onClick={() => tool.run(editor)}
          >
            {tool.label}
          </button>
        )
      )}
    </div>
  )
}
