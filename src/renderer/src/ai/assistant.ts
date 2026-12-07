import { create } from 'zustand'
import { AI_LIMITS, type AIContextReference as ContextRef } from '../../../shared/ai'
import type { MessageKey } from '../../../shared/messages'
import type {
  Character,
  ID,
  ScriptLineDraft,
  Term,
  TermInput,
  TermLinkInput
} from '../../../shared/types'
import { useLayout } from '../stores/layout'
import type { Page } from '../stores/nav'
import { useOutline } from '../stores/outline'
import { t } from '../stores/settings'
import { useTerms } from '../stores/terms'
import { formatSceneText } from './format'
import { aiErrorText } from './store'
import { contextId, type AIContextReference, type AIProjectData, type QuotedLines } from './types'

/** A part of the document quoted into the next message. */
export interface AskTarget {
  label: string
  text: string
  /** Set for script lines, so the reply can be written back over them. */
  lines?: QuotedLines
}

interface AssistantState {
  attachment: AskTarget | null
  /** Bumped to move keyboard focus into the chat input. */
  focusKey: number
}

export const useAssistant = create<AssistantState>(() => ({ attachment: null, focusKey: 0 }))

/** Opens the chat column; `target` is quoted into the next message. */
export function askAI(target?: AskTarget | null): void {
  useLayout.getState().setAssistantOpen(true)
  useAssistant.setState((s) => ({ attachment: target ?? null, focusKey: s.focusKey + 1 }))
}

/** Names the target after its first line, without Markdown markers. */
export function askTarget(text: string): AskTarget | null {
  const trimmed = text.trim()
  if (!trimmed) return null
  const label =
    trimmed
      .split('\n')
      .find((line) => line.trim())
      ?.replace(/^\s*(?:#+\s*|[-*+]\s+(?:\[[ xX]\]\s*)?|\d+\.\s+|>\s*)/, '')
      .trim() ?? ''
  return { label: label.length > 40 ? `${label.slice(0, 40)}…` : label, text: trimmed }
}

type ScriptLabels = { stage: string; narration: string }

/** The attached lines' text as one label; the count follows when several were picked. */
function linesLabel(text: string, count: number): string {
  const first = text.split('\n').find((line) => line.trim()) ?? ''
  const label = first.length > 40 ? `${first.slice(0, 40)}…` : first
  return count > 1 ? `${label} +${count - 1}` : label
}

/** Picked or dropped script lines as quoted script, so a reply can replace them. */
export function linesTarget(
  lineIds: readonly ID[],
  sceneId: ID,
  lines: readonly ScriptLineDraft[],
  characters: readonly Character[],
  labels: ScriptLabels
): AskTarget | null {
  const ids = new Set(lineIds)
  const chosen = lines.filter((line) => ids.has(line.id))
  const text = formatSceneText(chosen, characters, labels)
  if (!text.trim()) return null
  return {
    label: linesLabel(text, chosen.length),
    text,
    lines: { chapterId: sceneId, lineIds: chosen.map((line) => line.id) }
  }
}

/** A dragged text selection: the whole line when it covers all of it, otherwise the selected words. */
export function textTarget(
  selection: { lineId: ID; start: number; end: number },
  sceneId: ID,
  lines: readonly ScriptLineDraft[],
  characters: readonly Character[],
  labels: ScriptLabels
): AskTarget | null {
  const line = lines.find((item) => item.id === selection.lineId)
  if (!line) return null
  if (selection.start === 0 && selection.end >= line.content.length) {
    return linesTarget([line.id], sceneId, lines, characters, labels)
  }
  const fragment = line.content.slice(selection.start, selection.end)
  return askTarget(formatSceneText([{ ...line, content: fragment }], characters, labels))
}

export type AssistantScope = 'outline' | 'terms' | 'script' | 'general'

export function assistantScope(page: Page): AssistantScope {
  return page === 'outline' || page === 'terms' || page === 'script' ? page : 'general'
}

/** Extra instructions for the page the writer is on; the rest of the request matches the AI page. */
export const SCOPE_PROMPT: Record<AssistantScope, string> = {
  outline:
    'The user is working on the story outline in the reference material. Text quoted after the question is the part of the outline being discussed. When asked to draft, expand or restructure outline content, return Markdown made of headings and list items, without preamble or closing remarks.',
  terms:
    'The user is working on the glossary of a visual novel, which holds its world setting. When asked to write or expand an entry description, return only the description as plain prose, without a title, Markdown headings or preamble.',
  // Replies in this form parse back into typed script lines, with speakers matched to the cards.
  script:
    'The user is working on the script of the current scene in the reference material. Text quoted after the question consists of script lines in the form "Speaker: line" that the user picked to discuss. When asked to write, rewrite, polish or continue script lines, return only the script lines in the same "Speaker: line" form, one utterance per line, without Markdown, commentary or closing remarks.',
  general: ''
}

/** The material of the current page, attached to every message sent from the chat column. */
export function pageContext(
  scope: AssistantScope,
  data: AIProjectData,
  termId: ID | null
): AIContextReference[] {
  const refs: AIContextReference[] = []
  const add = (type: AIContextReference['type'], targetId: ID, title: string): void => {
    refs.push({ id: contextId(type, targetId), type, targetId, title })
  }
  if (data.project) add('project', data.project.id, data.project.title)
  if (scope === 'outline' && data.outline?.content.trim()) {
    add('outline', data.outline.id, t('ai.context.outline'))
  }
  if (scope === 'terms') {
    const term = data.terms.find((item) => item.id === termId)
    if (term) add('glossary', term.id, term.name)
  }
  if (scope === 'script') {
    const scene = data.scenes.find((item) => item.id === data.activeSceneId)
    if (scene) add('scene', scene.id, scene.title)
  }
  return refs
}

export const WELCOME_KEYS: Record<AssistantScope, { title: MessageKey; body: MessageKey }> = {
  outline: {
    title: 'ai.assistant.welcome.outline.title',
    body: 'ai.assistant.welcome.outline.body'
  },
  terms: {
    title: 'ai.assistant.welcome.terms.title',
    body: 'ai.assistant.welcome.terms.body'
  },
  script: {
    title: 'ai.assistant.welcome.script.title',
    body: 'ai.assistant.welcome.script.body'
  },
  general: {
    title: 'ai.title',
    body: 'ai.assistant.welcome.general.body'
  }
}

export interface AssistantPrompt {
  labelKey: MessageKey
  promptKey: MessageKey
}

/** Starters for an empty conversation on the page; a chip fills the input and can be edited first. */
export const QUICK_PROMPTS: Record<AssistantScope, readonly AssistantPrompt[]> = {
  outline: [
    {
      labelKey: 'ai.assistant.quick.outline.structure.label',
      promptKey: 'ai.assistant.quick.outline.structure.prompt'
    },
    {
      labelKey: 'ai.assistant.quick.outline.expand.label',
      promptKey: 'ai.assistant.quick.outline.expand.prompt'
    },
    {
      labelKey: 'ai.assistant.quick.outline.holes.label',
      promptKey: 'ai.assistant.quick.outline.holes.prompt'
    }
  ],
  terms: [
    {
      labelKey: 'ai.assistant.quick.terms.expand.label',
      promptKey: 'ai.assistant.quick.terms.expand.prompt'
    },
    {
      labelKey: 'ai.assistant.quick.terms.conflict.label',
      promptKey: 'ai.assistant.quick.terms.conflict.prompt'
    },
    {
      labelKey: 'ai.assistant.quick.terms.propose.label',
      promptKey: 'ai.assistant.quick.terms.propose.prompt'
    }
  ],
  script: [
    {
      labelKey: 'ai.assistant.quick.script.continue.label',
      promptKey: 'ai.assistant.quick.script.continue.prompt'
    },
    {
      labelKey: 'ai.assistant.quick.script.polish.label',
      promptKey: 'ai.assistant.quick.script.polish.prompt'
    },
    {
      labelKey: 'ai.assistant.quick.script.review.label',
      promptKey: 'ai.assistant.quick.script.review.prompt'
    }
  ],
  general: []
}

/** Starters for a message with an attached part of the outline. */
export const ATTACH_PROMPTS: readonly AssistantPrompt[] = [
  {
    labelKey: 'ai.assistant.attach.expand.label',
    promptKey: 'ai.assistant.attach.expand.prompt'
  },
  {
    labelKey: 'ai.assistant.attach.review.label',
    promptKey: 'ai.assistant.attach.review.prompt'
  },
  {
    labelKey: 'ai.assistant.attach.ideas.label',
    promptKey: 'ai.assistant.attach.ideas.prompt'
  }
]

/** Starters for a message with picked script lines attached. */
export const ATTACH_LINE_PROMPTS: readonly AssistantPrompt[] = [
  {
    labelKey: 'ai.assistant.attachLines.polish.label',
    promptKey: 'ai.assistant.attachLines.polish.prompt'
  },
  {
    labelKey: 'ai.assistant.attachLines.rewrite.label',
    promptKey: 'ai.assistant.attachLines.rewrite.prompt'
  },
  {
    labelKey: 'ai.assistant.attachLines.review.label',
    promptKey: 'ai.assistant.attachLines.review.prompt'
  }
]

/** Adds the text to the end of the outline; false when the document could not be read. */
export async function appendToOutline(projectId: ID, text: string): Promise<boolean> {
  if (useOutline.getState().projectId !== projectId) await useOutline.getState().load(projectId)
  const { projectId: loaded, loading, error, content } = useOutline.getState()
  // Writing over a document that failed to load would replace it with the reply alone.
  if (loaded !== projectId || loading || (error && !content)) return false
  const base = content.trimEnd()
  useOutline.getState().replaceContent(`${base}${base ? '\n\n' : ''}${text.trim()}\n`)
  return true
}

/** Replaces the entry's description with the text, keeping its other fields. */
export function setTermDescription(term: Term, text: string): Promise<boolean> {
  return useTerms.getState().update(term.id, {
    name: term.name,
    category: term.category,
    description: text.trim().slice(0, 5000),
    aliases: term.aliases,
    preferredForm: term.preferredForm,
    links: term.links.map((link) => ({
      relatedTermId: link.relatedTermId,
      characterId: link.characterId,
      note: link.note
    }))
  })
}

/** Entries sent as reference material when the AI writes a description. */
const TERM_CONTEXT_LIMIT = 30

/** Drafts a description for a glossary entry from the outline and the existing entries. */
export async function generateTermDescription(args: {
  projectId: ID
  /** The entry being edited, so it is not sent as its own reference. */
  termId: ID | null
  entry: Omit<TermInput, 'links'>
  links: readonly TermLinkInput[]
  categoryLabel: string
  terms: readonly Term[]
}): Promise<string> {
  const { projectId, termId, entry, links, categoryLabel, terms } = args
  const context: ContextRef[] = [{ type: 'project', targetId: projectId }]
  const outline = await window.api.outlines.get(projectId)
  if (outline?.content.trim()) context.push({ type: 'outline', targetId: outline.id })
  for (const link of links) {
    if (link.relatedTermId) context.push({ type: 'glossary', targetId: link.relatedTermId })
    else if (link.characterId) context.push({ type: 'character', targetId: link.characterId })
  }
  // Entries of the same category come first, so the limit keeps the closest material.
  const others = terms
    .filter((term) => term.id !== termId && !context.some((ref) => ref.targetId === term.id))
    .sort((a, b) => Number(b.category === entry.category) - Number(a.category === entry.category))
    .slice(0, TERM_CONTEXT_LIMIT)
  for (const term of others) context.push({ type: 'glossary', targetId: term.id })

  const fields = [
    `${t('term.name')}: ${entry.name.trim()}`,
    entry.aliases.length ? `${t('term.aliases')}: ${entry.aliases.join('、')}` : '',
    `${t('term.description')}: ${entry.description.trim() || t('term.ai.empty')}`
  ].filter(Boolean)
  const result = await window.api.ai.generate({
    messages: [
      {
        role: 'user',
        content: `${t('term.ai.prompt', { category: categoryLabel })}\n\n${fields.join('\n')}`
      }
    ],
    context: context.slice(0, AI_LIMITS.contextRefs.max)
  })
  if (!result.ok) throw new Error(aiErrorText(result.error))
  return result.text.trim().slice(0, 5000)
}
