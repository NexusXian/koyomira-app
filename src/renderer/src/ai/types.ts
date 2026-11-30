import type {
  Character,
  Chapter,
  ID,
  Outline,
  PlotThread,
  Project,
  ScriptLineDraft,
  Term,
  Variable
} from '../../../shared/types'

export type AIConversationType = 'chat' | 'writing' | 'analysis' | 'role'

export type AIContextType =
  | 'project'
  | 'character'
  | 'chapter'
  | 'scene'
  | 'line'
  | 'outline'
  | 'timeline'
  | 'foreshadowing'
  | 'glossary'
  | 'variable'

export type AIView = 'chat' | 'tools' | 'analysis' | 'roles' | 'history'

export interface AIConversation {
  id: string
  projectId: string
  title: string
  type: AIConversationType
  createdAt: string
  updatedAt: string
  contextIds: string[]
}

export interface AIMessage {
  id: string
  conversationId: string
  role: 'user' | 'assistant'
  content: string
  createdAt: string
  status: 'complete' | 'streaming' | 'error'
}

export interface AIContextReference {
  /** Stable id, also used by conversations: "type:targetId". */
  id: string
  type: AIContextType
  targetId: string
  title: string
  subtitle?: string
}

export interface AIContextGroup {
  type: AIContextType
  label: string
  items: AIContextReference[]
}

export type AISeverity = 'critical' | 'warning' | 'suggestion'

export type AIAnalysisTaskId =
  | 'logic'
  | 'characterConsistency'
  | 'relations'
  | 'foreshadowing'
  | 'timeline'
  | 'pacing'
  | 'plotHoles'

export interface AIAnalysisResult {
  id: string
  taskId: AIAnalysisTaskId
  type: string
  title: string
  description: string
  severity: AISeverity
  references: AIContextReference[]
  quote?: string
  suggestions: string[]
  createdAt: string
}

export type AIToolCategory = 'text' | 'dialogue' | 'plot'

export type AIToolId =
  | 'polish'
  | 'expand'
  | 'condense'
  | 'rewrite'
  | 'tone'
  | 'continue'
  | 'dialoguePolish'
  | 'voiceTune'
  | 'multiVersion'
  | 'emotion'
  | 'naturalness'
  | 'inspiration'
  | 'sceneIdea'
  | 'conflict'
  | 'outlineAdvice'
  | 'continuity'

export interface AIToolResult {
  id: string
  content: string
}

export interface AIToolOptions {
  count: number
  strength: 'light' | 'standard' | 'strong'
  characterId: ID | null
  instruction: string
}

export type AIRoleFunctionId = 'setting' | 'consistency' | 'language' | 'growth' | 'simulation'

export interface AIRoleReportSection {
  title: string
  body: string
  bullets?: string[]
}

export interface AIRoleReport {
  title: string
  summary: string
  sections: AIRoleReportSection[]
  createdAt: string
}

export interface AISavedContext {
  id: string
  projectId: ID
  name: string
  contextIds: string[]
  createdAt: string
}

export interface AIDraft {
  id: string
  projectId: ID
  title: string
  content: string
  source: string
  createdAt: string
}

export interface AIProjectData {
  project: Project | null
  characters: Character[]
  chapters: Chapter[]
  scenes: Chapter[]
  terms: Term[]
  threads: PlotThread[]
  variables: Variable[]
  outline: Outline | null
  activeSceneId: ID | null
  activeLines: ScriptLineDraft[]
  ready: boolean
}

export const contextId = (type: AIContextType, targetId: ID): string => `${type}:${targetId}`
