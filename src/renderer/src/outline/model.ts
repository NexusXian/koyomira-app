import { Marked, type Tokens } from 'marked'

// Private instance: @tiptap/markdown registers extensions on the global marked, changing token types.
const markdown = new Marked()

export type NodeKind = 'heading' | 'item'

/** One heading or list item of the outline. The Markdown text stays the source of truth. */
export interface OutlineNode {
  id: string
  kind: NodeKind
  title: string
  /** Markdown under the title that is not a child node (paragraphs, code, quotes…). */
  body: string
  /** Heading level as written; new headings get parent level + 1. */
  depth?: number
  /** Task-list state; undefined for items without a checkbox. */
  checked?: boolean
  /** Child list items are written as an ordered list. */
  ordered?: boolean
  children: OutlineNode[]
}

export interface OutlineTree {
  root: OutlineNode
  /** True when the document has no single leading H1, so the root is the project title. */
  virtualRoot: boolean
}

const MAX_HEADING = 6
const DEFAULT_HEADING_LEVELS = 3

export const newId = (): string => crypto.randomUUID()

export function parseOutline(text: string, fallbackTitle: string): OutlineTree {
  const tokens = markdown.lexer(text)
  const content = tokens.filter((t) => t.type !== 'space')
  const headings = content.filter((t): t is Tokens.Heading => t.type === 'heading')
  const first = content[0]
  const realRoot =
    first?.type === 'heading' &&
    (first as Tokens.Heading).depth === 1 &&
    headings.filter((h) => h.depth === 1).length === 1

  // Ids are derived from position so re-parsing unchanged text keeps React keys stable.
  const childId = (parent: OutlineNode): string => `${parent.id}-${parent.children.length}`

  const root: OutlineNode = {
    id: 'n',
    kind: 'heading',
    title: realRoot ? (first as Tokens.Heading).text : fallbackTitle,
    body: '',
    depth: realRoot ? 1 : 0,
    children: []
  }
  const stack: OutlineNode[] = [root]
  const bodies = new Map<OutlineNode, string[]>()
  const top = (): OutlineNode => stack[stack.length - 1]

  for (const tok of content) {
    if (realRoot && tok === first) continue
    if (tok.type === 'heading') {
      const heading = tok as Tokens.Heading
      while (stack.length > 1 && (top().depth ?? 0) >= heading.depth) stack.pop()
      const node: OutlineNode = {
        id: childId(top()),
        kind: 'heading',
        title: heading.text,
        body: '',
        depth: heading.depth,
        children: []
      }
      top().children.push(node)
      stack.push(node)
    } else if (tok.type === 'list') {
      const list = tok as Tokens.List
      const parent = top()
      if (!parent.children.some((c) => c.kind === 'item')) parent.ordered = list.ordered
      for (const item of list.items) parent.children.push(parseItem(item, childId(parent)))
    } else {
      const parts = bodies.get(top()) ?? []
      parts.push(tok.raw.trim())
      bodies.set(top(), parts)
    }
  }
  for (const [node, parts] of bodies) node.body = parts.join('\n\n')
  return { root, virtualRoot: !realRoot }
}

function parseItem(item: Tokens.ListItem, id: string): OutlineNode {
  const node: OutlineNode = {
    id,
    kind: 'item',
    title: '',
    body: '',
    checked: item.task ? Boolean(item.checked) : undefined,
    children: []
  }
  const body: string[] = []
  let titled = false
  for (const tok of item.tokens) {
    if (tok.type === 'checkbox' || tok.type === 'space') continue
    if (tok.type === 'list') {
      const list = tok as Tokens.List
      node.ordered ??= list.ordered
      for (const sub of list.items) {
        node.children.push(parseItem(sub, `${id}-${node.children.length}`))
      }
    } else if (!titled && (tok.type === 'text' || tok.type === 'paragraph')) {
      const [title, ...rest] = tok.raw.trim().split('\n')
      node.title = title.trim()
      if (rest.length) body.push(rest.join('\n').trim())
      titled = true
    } else {
      body.push(tok.raw.trim())
    }
  }
  node.body = body.join('\n\n')
  return node
}

const oneLine = (s: string): string => s.replace(/\s*\n\s*/g, ' ').trim()

export function serializeOutline(tree: OutlineTree): string {
  const out: string[] = []
  const { root } = tree
  if (!tree.virtualRoot) out.push(`# ${oneLine(root.title)}`)
  if (root.body) out.push(root.body)
  writeChildren(root, root.depth ?? 0, out)
  return out.length ? out.join('\n\n') + '\n' : ''
}

/** Markdown for one node and its descendants, as quoted when asking the AI about it. */
export function serializeNode(node: OutlineNode): string {
  if (node.kind === 'item') return writeItem(node, 0, null)
  const depth = Math.min(MAX_HEADING, Math.max(1, node.depth ?? DEFAULT_HEADING_LEVELS))
  const out = [`${'#'.repeat(depth)} ${oneLine(node.title)}`]
  if (node.body) out.push(node.body)
  writeChildren(node, depth, out)
  return out.join('\n\n') + '\n'
}

// List items must come right after the body, before any sub-heading, to stay under this node.
function writeChildren(node: OutlineNode, depth: number, out: string[]): void {
  const asHeading = (c: OutlineNode): boolean => c.kind === 'heading' && depth < MAX_HEADING
  const items = node.children.filter((c) => !asHeading(c))
  const headings = node.children.filter(asHeading)
  if (items.length) {
    out.push(items.map((c, i) => writeItem(c, 0, node.ordered ? i + 1 : null)).join('\n'))
  }
  // Siblings share one level, or a deeper sibling would re-parse as a child of the one before it.
  const written = Math.min(...headings.map((h) => h.depth ?? depth + 1))
  const level = Math.min(MAX_HEADING, Math.max(depth + 1, written))
  for (const h of headings) {
    out.push(`${'#'.repeat(level)} ${oneLine(h.title)}`)
    if (h.body) out.push(h.body)
    writeChildren(h, level, out)
  }
}

function writeItem(node: OutlineNode, indent: number, number: number | null): string {
  const marker = number === null ? '-' : `${number}.`
  const box = node.checked === undefined ? '' : node.checked ? '[x] ' : '[ ] '
  const inner = ' '.repeat(indent + marker.length + 1)
  let s = `${' '.repeat(indent)}${marker} ${box}${oneLine(node.title)}`
  if (node.body) {
    s +=
      '\n' +
      node.body
        .split('\n')
        .map((l) => (l ? inner + l : l))
        .join('\n')
  }
  if (node.children.length) {
    s +=
      '\n' +
      node.children
        .map((c, i) => writeItem(c, inner.length, node.ordered ? i + 1 : null))
        .join('\n')
  }
  return s
}

/** Kind and heading level for a node created by the user under `parent`. */
export function inferChild(parent: OutlineNode): Pick<OutlineNode, 'kind' | 'depth'> {
  const sibling = parent.children[parent.children.length - 1]
  if (parent.kind === 'item') return { kind: 'item' }
  if (sibling) return { kind: sibling.kind, depth: sibling.depth }
  // H1 is reserved for the document title, so top-level sections start at H2.
  const depth = Math.max(2, (parent.depth ?? 0) + 1)
  return depth <= DEFAULT_HEADING_LEVELS ? { kind: 'heading', depth } : { kind: 'item' }
}

export function createChild(parent: OutlineNode, title: string): OutlineNode {
  return { id: newId(), title, body: '', children: [], ...inferChild(parent) }
}

/** Finds the node with `id` and its parent (null for the root). */
export function locate(
  root: OutlineNode,
  id: string
): { node: OutlineNode; parent: OutlineNode | null } | null {
  if (root.id === id) return { node: root, parent: null }
  for (const child of root.children) {
    if (child.id === id) return { node: child, parent: root }
    const found = locate(child, id)
    if (found) return found
  }
  return null
}

export function countDescendants(node: OutlineNode): number {
  return node.children.reduce((n, c) => n + 1 + countDescendants(c), 0)
}
