import {
  ArrowRightToLine,
  BookOpen,
  Brain,
  CalendarClock,
  CircleAlert,
  Clapperboard,
  Expand,
  Gauge,
  GitBranch,
  GitCompareArrows,
  History,
  Languages,
  Layers,
  Lightbulb,
  Link2,
  ListChecks,
  ListTree,
  MessageSquareText,
  MessagesSquare,
  Mic,
  Network,
  PenLine,
  RefreshCw,
  ScanSearch,
  ScrollText,
  Search,
  Shrink,
  SlidersHorizontal,
  Smile,
  Sparkles,
  Swords,
  TrendingUp,
  UserRoundCheck,
  UserRoundSearch,
  Users,
  UsersRound,
  Variable,
  Waypoints,
  type LucideIcon
} from 'lucide-react'
import type { MessageKey } from '../../../shared/messages'
import type {
  AIAnalysisTaskId,
  AIContextType,
  AIConversationType,
  AIRoleFunctionId,
  AISeverity,
  AIToolCategory,
  AIToolId,
  AIView
} from './types'

export interface AINavItem {
  view: AIView
  labelKey: MessageKey
  icon: LucideIcon
}

export const AI_NAV: readonly AINavItem[] = [
  { view: 'chat', labelKey: 'ai.view.chat', icon: MessagesSquare },
  { view: 'tools', labelKey: 'ai.view.tools', icon: PenLine },
  { view: 'analysis', labelKey: 'ai.view.analysis', icon: ScanSearch },
  { view: 'roles', labelKey: 'ai.view.roles', icon: Users },
  { view: 'history', labelKey: 'ai.view.history', icon: History }
]

export interface AIQuickStart {
  id: string
  labelKey: MessageKey
  promptKey: MessageKey
  icon: LucideIcon
}

export const AI_QUICK_STARTS: readonly AIQuickStart[] = [
  { id: 'plot', labelKey: 'ai.quick.plot.label', promptKey: 'ai.quick.plot.prompt', icon: Network },
  {
    id: 'character',
    labelKey: 'ai.quick.character.label',
    promptKey: 'ai.quick.character.prompt',
    icon: UserRoundCheck
  },
  {
    id: 'dialogue',
    labelKey: 'ai.quick.dialogue.label',
    promptKey: 'ai.quick.dialogue.prompt',
    icon: MessageSquareText
  },
  {
    id: 'role',
    labelKey: 'ai.quick.role.label',
    promptKey: 'ai.quick.role.prompt',
    icon: Waypoints
  },
  {
    id: 'detail',
    labelKey: 'ai.quick.detail.label',
    promptKey: 'ai.quick.detail.prompt',
    icon: Search
  },
  {
    id: 'foreshadow',
    labelKey: 'ai.quick.foreshadow.label',
    promptKey: 'ai.quick.foreshadow.prompt',
    icon: GitBranch
  }
]

export const AI_VIEW_KEYS: Record<AIView, MessageKey> = {
  chat: 'ai.view.chat',
  tools: 'ai.view.tools',
  analysis: 'ai.view.analysis',
  roles: 'ai.view.roles',
  history: 'ai.view.history'
}

export const AI_TYPE_KEYS: Record<AIConversationType, MessageKey> = {
  chat: 'ai.type.chat',
  writing: 'ai.type.writing',
  analysis: 'ai.type.analysis',
  role: 'ai.type.role'
}

export const AI_TYPE_ICONS: Record<AIConversationType, LucideIcon> = {
  chat: MessagesSquare,
  writing: PenLine,
  analysis: ScanSearch,
  role: Users
}

export const CONTEXT_TYPE_ICONS: Record<AIContextType, LucideIcon> = {
  project: BookOpen,
  character: UsersRound,
  chapter: ScrollText,
  scene: Clapperboard,
  line: MessageSquareText,
  outline: ListTree,
  timeline: CalendarClock,
  foreshadowing: GitBranch,
  glossary: BookOpen,
  variable: Variable
}

export interface AIToolMeta {
  id: AIToolId
  category: AIToolCategory
  nameKey: MessageKey
  descKey: MessageKey
  icon: LucideIcon
}

export const AI_TOOL_CATEGORIES: readonly {
  id: AIToolCategory
  labelKey: MessageKey
  tools: readonly AIToolMeta[]
}[] = [
  {
    id: 'text',
    labelKey: 'ai.tools.text',
    tools: [
      {
        id: 'polish',
        category: 'text',
        nameKey: 'ai.tool.polish.name',
        descKey: 'ai.tool.polish.desc',
        icon: Sparkles
      },
      {
        id: 'expand',
        category: 'text',
        nameKey: 'ai.tool.expand.name',
        descKey: 'ai.tool.expand.desc',
        icon: Expand
      },
      {
        id: 'condense',
        category: 'text',
        nameKey: 'ai.tool.condense.name',
        descKey: 'ai.tool.condense.desc',
        icon: Shrink
      },
      {
        id: 'rewrite',
        category: 'text',
        nameKey: 'ai.tool.rewrite.name',
        descKey: 'ai.tool.rewrite.desc',
        icon: RefreshCw
      },
      {
        id: 'tone',
        category: 'text',
        nameKey: 'ai.tool.tone.name',
        descKey: 'ai.tool.tone.desc',
        icon: SlidersHorizontal
      },
      {
        id: 'continue',
        category: 'text',
        nameKey: 'ai.tool.continue.name',
        descKey: 'ai.tool.continue.desc',
        icon: ArrowRightToLine
      }
    ]
  },
  {
    id: 'dialogue',
    labelKey: 'ai.tools.dialogue',
    tools: [
      {
        id: 'dialoguePolish',
        category: 'dialogue',
        nameKey: 'ai.tool.dialoguePolish.name',
        descKey: 'ai.tool.dialoguePolish.desc',
        icon: MessageSquareText
      },
      {
        id: 'voiceTune',
        category: 'dialogue',
        nameKey: 'ai.tool.voiceTune.name',
        descKey: 'ai.tool.voiceTune.desc',
        icon: Mic
      },
      {
        id: 'multiVersion',
        category: 'dialogue',
        nameKey: 'ai.tool.multiVersion.name',
        descKey: 'ai.tool.multiVersion.desc',
        icon: Layers
      },
      {
        id: 'emotion',
        category: 'dialogue',
        nameKey: 'ai.tool.emotion.name',
        descKey: 'ai.tool.emotion.desc',
        icon: Smile
      },
      {
        id: 'naturalness',
        category: 'dialogue',
        nameKey: 'ai.tool.naturalness.name',
        descKey: 'ai.tool.naturalness.desc',
        icon: Gauge
      }
    ]
  },
  {
    id: 'plot',
    labelKey: 'ai.tools.plot',
    tools: [
      {
        id: 'inspiration',
        category: 'plot',
        nameKey: 'ai.tool.inspiration.name',
        descKey: 'ai.tool.inspiration.desc',
        icon: Lightbulb
      },
      {
        id: 'sceneIdea',
        category: 'plot',
        nameKey: 'ai.tool.sceneIdea.name',
        descKey: 'ai.tool.sceneIdea.desc',
        icon: Clapperboard
      },
      {
        id: 'conflict',
        category: 'plot',
        nameKey: 'ai.tool.conflict.name',
        descKey: 'ai.tool.conflict.desc',
        icon: Swords
      },
      {
        id: 'outlineAdvice',
        category: 'plot',
        nameKey: 'ai.tool.outlineAdvice.name',
        descKey: 'ai.tool.outlineAdvice.desc',
        icon: ListChecks
      },
      {
        id: 'continuity',
        category: 'plot',
        nameKey: 'ai.tool.continuity.name',
        descKey: 'ai.tool.continuity.desc',
        icon: Link2
      }
    ]
  }
]

export const AI_TOOLS: readonly AIToolMeta[] = AI_TOOL_CATEGORIES.flatMap((group) => group.tools)

export function findTool(id: AIToolId | null): AIToolMeta | null {
  return id ? (AI_TOOLS.find((tool) => tool.id === id) ?? null) : null
}

export interface AIAnalysisTaskMeta {
  id: AIAnalysisTaskId
  nameKey: MessageKey
  descKey: MessageKey
  icon: LucideIcon
}

export const AI_ANALYSIS_TASKS: readonly AIAnalysisTaskMeta[] = [
  {
    id: 'logic',
    nameKey: 'ai.analysis.logic.name',
    descKey: 'ai.analysis.logic.desc',
    icon: Network
  },
  {
    id: 'characterConsistency',
    nameKey: 'ai.analysis.characterConsistency.name',
    descKey: 'ai.analysis.characterConsistency.desc',
    icon: UserRoundSearch
  },
  {
    id: 'relations',
    nameKey: 'ai.analysis.relations.name',
    descKey: 'ai.analysis.relations.desc',
    icon: UsersRound
  },
  {
    id: 'foreshadowing',
    nameKey: 'ai.analysis.foreshadowing.name',
    descKey: 'ai.analysis.foreshadowing.desc',
    icon: GitBranch
  },
  {
    id: 'timeline',
    nameKey: 'ai.analysis.timeline.name',
    descKey: 'ai.analysis.timeline.desc',
    icon: CalendarClock
  },
  {
    id: 'pacing',
    nameKey: 'ai.analysis.pacing.name',
    descKey: 'ai.analysis.pacing.desc',
    icon: Gauge
  },
  {
    id: 'plotHoles',
    nameKey: 'ai.analysis.plotHoles.name',
    descKey: 'ai.analysis.plotHoles.desc',
    icon: CircleAlert
  }
]

export const SEVERITY_KEYS: Record<AISeverity, MessageKey> = {
  critical: 'ai.severity.critical',
  warning: 'ai.severity.warning',
  suggestion: 'ai.severity.suggestion'
}

export interface AIRoleFunctionMeta {
  id: AIRoleFunctionId
  nameKey: MessageKey
  descKey: MessageKey
  icon: LucideIcon
}

export const AI_ROLE_FUNCTIONS: readonly AIRoleFunctionMeta[] = [
  {
    id: 'setting',
    nameKey: 'ai.role.setting.name',
    descKey: 'ai.role.setting.desc',
    icon: Brain
  },
  {
    id: 'consistency',
    nameKey: 'ai.role.consistency.name',
    descKey: 'ai.role.consistency.desc',
    icon: GitCompareArrows
  },
  {
    id: 'language',
    nameKey: 'ai.role.language.name',
    descKey: 'ai.role.language.desc',
    icon: Languages
  },
  {
    id: 'growth',
    nameKey: 'ai.role.growth.name',
    descKey: 'ai.role.growth.desc',
    icon: TrendingUp
  },
  {
    id: 'simulation',
    nameKey: 'ai.role.simulation.name',
    descKey: 'ai.role.simulation.desc',
    icon: Waypoints
  }
]
