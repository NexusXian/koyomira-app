import { useEffect, useRef } from 'react'
import MindElixir, { type MindElixirData, type NodeObj } from 'mind-elixir'
import { en, ja, ru, zh_CN } from 'mind-elixir/i18n'
import 'mind-elixir/style.css'
import type { Language } from '../../../shared/settings'
import { askTarget, type AskTarget } from '../ai/assistant'
import { useSettings, useT } from '../stores/settings'
import {
  inferChild,
  locate,
  parseOutline,
  serializeNode,
  serializeOutline,
  type OutlineNode,
  type OutlineTree
} from './model'

type Meta = Pick<OutlineNode, 'kind' | 'depth' | 'body' | 'checked' | 'ordered'>

/** Selection events reach the listeners once `currentNodes` is up to date. */
const SELECTION_EVENTS = ['selectNodes', 'unselectNodes', 'selectNewNode', 'refresh'] as const

interface Props {
  value: string
  revision: number
  projectTitle: string
  onChange(markdown: string): void
  onAskTarget(target: AskTarget | null): void
}

const LOCALES: Record<Language, typeof en> = { 'zh-CN': zh_CN, en, ja, ru }
const darkQuery = window.matchMedia('(prefers-color-scheme: dark)')

function themeFor(dark: boolean): typeof MindElixir.THEME {
  const base = dark ? MindElixir.DARK_THEME : MindElixir.THEME
  return { ...base, cssVar: { ...base.cssVar, '--bgcolor': 'transparent' } }
}

function toMind(node: OutlineNode): NodeObj<Meta> {
  return {
    id: node.id,
    topic: node.title,
    expanded: true,
    icons: node.checked === undefined ? undefined : [node.checked ? '☑' : '☐'],
    metadata: {
      kind: node.kind,
      depth: node.depth,
      body: node.body,
      checked: node.checked,
      ordered: node.ordered
    },
    children: node.children.map(toMind)
  }
}

// Nodes added in the map have no metadata; they take the kind their siblings or parent imply.
function fromMind(obj: NodeObj<Meta>, inferred: Pick<OutlineNode, 'kind' | 'depth'>): OutlineNode {
  const m = obj.metadata
  const node: OutlineNode = {
    id: obj.id,
    title: obj.topic,
    body: m?.body ?? '',
    kind: m?.kind ?? inferred.kind,
    depth: m ? m.depth : inferred.depth,
    checked: m?.checked,
    ordered: m?.ordered,
    children: []
  }
  for (const child of obj.children ?? []) node.children.push(fromMind(child, inferChild(node)))
  return node
}

function toData(tree: OutlineTree): MindElixirData<Meta> {
  return { nodeData: toMind(tree.root) }
}

export function MindMap({
  value,
  revision,
  projectTitle,
  onChange,
  onAskTarget
}: Props): React.JSX.Element {
  const t = useT()
  const language = useSettings((s) => s.settings.language)
  const hostRef = useRef<HTMLDivElement>(null)
  const reloadRef = useRef<(() => void) | null>(null)
  const virtualRef = useRef(true)
  const lastRef = useRef('')
  const latest = useRef({ value, projectTitle, onChange, onAskTarget })
  useEffect(() => {
    latest.current = { value, projectTitle, onChange, onAskTarget }
  })

  useEffect(() => {
    const host = hostRef.current
    if (!host) return
    const mind = new MindElixir<Meta>({
      el: host,
      direction: MindElixir.SIDE,
      newTopicName: t('outline.newNode'),
      contextMenu: { focus: true, link: false, locale: LOCALES[language] },
      theme: themeFor(darkQuery.matches),
      allowUndo: true
    })

    const load = (): MindElixirData<Meta> => {
      const tree = parseOutline(latest.current.value, latest.current.projectTitle)
      virtualRef.current = tree.virtualRoot
      lastRef.current = serializeOutline(tree)
      return toData(tree)
    }

    // linkDiv runs after every edit, move, undo and redo, so one listener covers all changes.
    const emit = (): void => {
      const nodeData = mind.getData().nodeData as NodeObj<Meta>
      const root = fromMind(nodeData, { kind: 'heading', depth: 0 })
      // Renaming the project-title root turns it into a real "# title" line.
      const virtualRoot = virtualRef.current && root.title === latest.current.projectTitle
      root.depth = virtualRoot ? 0 : 1
      const md = serializeOutline({ root, virtualRoot })
      if (md === lastRef.current) return
      lastRef.current = md
      latest.current.onChange(md)
    }

    // The selected node, as the rest of the outline would serialize it.
    const report = (): void => {
      const state = latest.current
      const current = mind.currentNodes?.[0]?.nodeObj
      const node =
        current && current.id !== mind.nodeData.id
          ? locate(
              fromMind(mind.getData().nodeData as NodeObj<Meta>, { kind: 'heading', depth: 0 }),
              current.id
            )?.node
          : null
      state.onAskTarget(node ? askTarget(serializeNode(node)) : null)
    }

    const onScheme = (e: MediaQueryListEvent): void => mind.changeTheme(themeFor(e.matches))
    darkQuery.addEventListener('change', onScheme)
    void mind.init(load()).then(() => {
      mind.bus?.addListener('linkDiv', emit)
      for (const event of SELECTION_EVENTS) mind.bus?.addListener(event, report)
    })
    reloadRef.current = () => {
      mind.refresh(load())
      mind.clearHistory?.()
    }

    return () => {
      darkQuery.removeEventListener('change', onScheme)
      mind.bus?.removeListener('linkDiv', emit)
      for (const event of SELECTION_EVENTS) mind.bus?.removeListener(event, report)
      latest.current.onAskTarget(null)
      mind.destroy()
      reloadRef.current = null
    }
    // Locale and placeholder text are fixed at creation; the view remounts when the page reopens.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  const lastRevision = useRef(revision)
  useEffect(() => {
    if (revision === lastRevision.current) return
    lastRevision.current = revision
    reloadRef.current?.()
  }, [revision])

  return (
    <div className="outline-mindmap">
      <div ref={hostRef} className="mindmap-host" />
      <p className="mindmap-hint">{t('outline.mindmapHint')}</p>
    </div>
  )
}
