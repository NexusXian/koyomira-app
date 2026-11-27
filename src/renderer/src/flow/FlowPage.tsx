import { useEffect, useMemo, useState } from 'react'
import {
  Background,
  Controls,
  Handle,
  MarkerType,
  MiniMap,
  Position,
  ReactFlow,
  type Edge,
  type Node,
  type NodeProps
} from '@xyflow/react'
import '@xyflow/react/dist/style.css'
import dagre from '@dagrejs/dagre'
import { Flag, Play, RefreshCw, Route, TriangleAlert, X } from 'lucide-react'
import type { Chapter, ID, ScriptLine } from '../../../shared/types'
import { useT } from '../stores/settings'
import { useWorkspace } from '../stores/workspace'
import { ENDING_COLORS, analyzeFlow, type FlowAnalysis, type IssueKind } from '../utils/branching'

const NODE_WIDTH = 200
const NODE_HEIGHT = 64

interface SceneData extends Record<string, unknown> {
  chapter: Chapter
  isStart: boolean
  reachable: boolean
  issues: IssueKind[]
  active: boolean
}

type SceneNode = Node<SceneData, 'scene'>

function SceneNodeView({ data }: NodeProps<SceneNode>): React.JSX.Element {
  const t = useT()
  const { chapter, isStart, reachable, issues, active } = data
  const ending = chapter.endingType
  return (
    <div
      className={`flow-node ${active ? 'active' : ''} ${reachable ? '' : 'unreachable'} ${
        ending ? 'ending' : ''
      }`}
      style={ending ? ({ '--ending': ENDING_COLORS[ending] } as React.CSSProperties) : undefined}
      title={issues.map((k) => t(`issue.${k}`)).join('\n') || undefined}
    >
      <Handle type="target" position={Position.Top} isConnectable={false} />
      <div className="flow-node-title">
        {isStart && <Play className="flow-start" />}
        <span>{chapter.title}</span>
        {issues.length > 0 && <TriangleAlert className="flow-warn" />}
      </div>
      <div className="flow-node-meta">
        {chapter.routeName && (
          <span className="flow-chip route">
            <Route />
            {chapter.routeName}
          </span>
        )}
        {ending && (
          <span className="flow-chip ending">
            <Flag />
            {chapter.endingName || t(`ending.${ending}`)}
          </span>
        )}
        {!chapter.routeName && !ending && (
          <span className="flow-words">{t('common.words', { n: chapter.wordCount })}</span>
        )}
      </div>
      <Handle type="source" position={Position.Bottom} isConnectable={false} />
    </div>
  )
}

const nodeTypes = { scene: SceneNodeView }

function layout(flow: FlowAnalysis, activeId: ID | null): { nodes: SceneNode[]; edges: Edge[] } {
  const g = new dagre.graphlib.Graph()
  g.setGraph({ rankdir: 'TB', nodesep: 40, ranksep: 70 })
  g.setDefaultEdgeLabel(() => ({}))
  for (const s of flow.scenes) g.setNode(s.id, { width: NODE_WIDTH, height: NODE_HEIGHT })
  for (const e of flow.edges) g.setEdge(e.source, e.target)
  dagre.layout(g)

  const issuesByScene = new Map<ID, IssueKind[]>()
  for (const i of flow.issues) {
    issuesByScene.set(i.chapterId, [...(issuesByScene.get(i.chapterId) ?? []), i.kind])
  }

  const nodes: SceneNode[] = flow.scenes.map((s) => {
    const { x, y } = g.node(s.id)
    return {
      id: s.id,
      type: 'scene',
      position: { x: x - NODE_WIDTH / 2, y: y - NODE_HEIGHT / 2 },
      data: {
        chapter: s,
        isStart: s.id === flow.startId,
        reachable: flow.reachable.has(s.id),
        issues: issuesByScene.get(s.id) ?? [],
        active: s.id === activeId
      }
    }
  })
  const edges: Edge[] = flow.edges.map((e) => ({
    id: e.id,
    source: e.source,
    target: e.target,
    label: e.label,
    className: `flow-edge ${e.kind} ${e.conditional ? 'conditional' : ''}`,
    markerEnd: { type: MarkerType.ArrowClosed, width: 16, height: 16 },
    animated: e.kind === 'choice' && e.conditional
  }))
  return { nodes, edges }
}

export function FlowPage({
  onClose,
  onOpenScene
}: {
  onClose(): void
  onOpenScene(): void
}): React.JSX.Element {
  const t = useT()
  const projectId = useWorkspace((s) => s.activeProjectId)
  const chapters = useWorkspace((s) => s.chapters)
  const variables = useWorkspace((s) => s.variables)
  const activeChapterId = useWorkspace((s) => s.activeChapterId)
  const editingLines = useWorkspace((s) => s.lines)
  const openChapter = useWorkspace((s) => s.openChapter)
  const flush = useWorkspace((s) => s.flush)
  const [saved, setSaved] = useState<ScriptLine[] | null>(null)
  const [reload, setReload] = useState(0)
  const [dark, setDark] = useState(() => window.matchMedia('(prefers-color-scheme: dark)').matches)

  useEffect(() => {
    const query = window.matchMedia('(prefers-color-scheme: dark)')
    const onChange = (): void => setDark(query.matches)
    query.addEventListener('change', onChange)
    return () => query.removeEventListener('change', onChange)
  }, [])

  useEffect(() => {
    if (!projectId) return
    let cancelled = false
    void (async () => {
      await flush()
      const lines = await window.api.lines.listProject(projectId)
      if (!cancelled) setSaved(lines)
    })()
    return () => {
      cancelled = true
    }
  }, [projectId, flush, reload])

  const flow = useMemo(() => {
    if (!saved) return null
    const byChapter = new Map<ID, ScriptLine[]>()
    for (const line of saved) {
      byChapter.set(line.chapterId, [...(byChapter.get(line.chapterId) ?? []), line])
    }
    // The open scene may have edits that are not saved yet.
    if (activeChapterId) byChapter.set(activeChapterId, editingLines as ScriptLine[])
    return analyzeFlow(chapters, byChapter, variables)
  }, [saved, chapters, variables, activeChapterId, editingLines])

  const graph = useMemo(
    () => (flow ? layout(flow, activeChapterId) : null),
    [flow, activeChapterId]
  )

  const counts = useMemo(() => {
    if (!flow) return null
    return {
      scenes: flow.scenes.length,
      endings: flow.scenes.filter((s) => s.endingType).length,
      routes: new Set(flow.scenes.map((s) => s.routeName).filter(Boolean)).size,
      issues: flow.issues.length
    }
  }, [flow])

  const issueList = useMemo(() => {
    if (!flow) return []
    const byId = new Map(flow.scenes.map((s) => [s.id, s]))
    return flow.issues.map((i, n) => ({ key: n, ...i, scene: byId.get(i.chapterId) }))
  }, [flow])

  const open = (id: ID): void => {
    void openChapter(id).then(onOpenScene)
  }

  return (
    <main className="editor flow-page" data-tour="flow-page">
      <div className="editor-head">
        <h2>{t('flow.title')}</h2>
        {counts && (
          <span className="flow-stats">
            {t('flow.stats', {
              scenes: counts.scenes,
              routes: counts.routes,
              endings: counts.endings
            })}
          </span>
        )}
        <button className="ghost" onClick={() => setReload((n) => n + 1)}>
          <RefreshCw />
          {t('flow.refresh')}
        </button>
        <button className="ghost" onClick={onClose}>
          <X />
          {t('common.close')}
        </button>
      </div>
      <div className="flow-body">
        <div className="flow-canvas">
          {graph && graph.nodes.length === 0 && (
            <p className="muted flow-empty">{t('flow.empty')}</p>
          )}
          {graph && graph.nodes.length > 0 && (
            <ReactFlow
              nodes={graph.nodes}
              edges={graph.edges}
              nodeTypes={nodeTypes}
              forceColorMode={dark ? 'dark' : 'light'}
              nodesDraggable={false}
              nodesConnectable={false}
              edgesFocusable={false}
              minZoom={0.2}
              fitView
              fitViewOptions={{ padding: 0.2, maxZoom: 1 }}
              proOptions={{ hideAttribution: true }}
              onNodeClick={(_, node) => open(node.id)}
            >
              <Background gap={20} />
              <Controls showInteractive={false} />
              <MiniMap pannable zoomable />
            </ReactFlow>
          )}
        </div>
        <aside className="flow-side">
          <div className="flow-legend">
            <span className="legend-item next">{t('flow.legend.next')}</span>
            <span className="legend-item choice">{t('flow.legend.choice')}</span>
            <span className="legend-item jump">{t('flow.legend.jump')}</span>
            <span className="legend-item conditional">{t('flow.legend.conditional')}</span>
          </div>
          <h3 className="flow-side-title">
            <TriangleAlert />
            {t('flow.issues', { n: counts?.issues ?? 0 })}
          </h3>
          {issueList.length === 0 && <p className="muted">{t('flow.noIssues')}</p>}
          <ul className="issue-list">
            {issueList.map((i) => (
              <li key={i.key}>
                <button className="issue-item" onClick={() => open(i.chapterId)}>
                  <span className="issue-scene">{i.scene?.title ?? '?'}</span>
                  <span className="issue-text">{t(`issue.${i.kind}`)}</span>
                </button>
              </li>
            ))}
          </ul>
        </aside>
      </div>
    </main>
  )
}
