import type { Chapter, Character, ID, PlotThread, Project, ScriptLine } from '../../../shared/types'
import { useSettings } from '../stores/settings'
import { formatSceneText } from './format'
import {
  contextId,
  type AIAnalysisResult,
  type AIAnalysisTaskId,
  type AIConversation,
  type AIContextReference,
  type AIMessage,
  type AIProjectData,
  type AIRoleFunctionId,
  type AIRoleReport,
  type AIRoleReportSection,
  type AISeverity,
  type AIToolId,
  type AIToolOptions,
  type AIToolResult
} from './types'

type MockLang = 'zh' | 'en'

function lang(): MockLang {
  return useSettings.getState().settings.language === 'zh-CN' ? 'zh' : 'en'
}

function tx(zh: string, en: string): string {
  return lang() === 'zh' ? zh : en
}

function delay(ms = 700): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms))
}

const q = (text: string): string => (lang() === 'zh' ? `「${text}」` : `“${text}”`)

function projectTitle(data: AIProjectData): string {
  return data.project?.title || tx('当前工程', 'this project')
}

interface TextLine {
  type: string
  content: string
  characterId?: ID | null
  narration?: boolean
  chapterId?: ID
}

function lineText(data: AIProjectData, line: TextLine): string {
  const character = data.characters.find((c) => c.id === line.characterId)
  const speaker =
    character?.name ?? (line.narration ? tx('旁白', 'Narration') : tx('演出', 'Stage'))
  if (line.type === 'stage') return line.content
  return `${speaker}：${line.content}`
}

function lineQuote(
  data: AIProjectData,
  lines: readonly TextLine[],
  predicate?: (line: TextLine) => boolean
): string | undefined {
  const line = lines.find(
    (item) => item.type === 'dialogue' && item.content.trim() && (!predicate || predicate(item))
  )
  return line ? lineText(data, line) : undefined
}

function contextCharacters(refs: readonly AIContextReference[], data: AIProjectData): Character[] {
  const ids = new Set(refs.filter((ref) => ref.type === 'character').map((ref) => ref.targetId))
  return data.characters.filter((character) => ids.has(character.id))
}

function contextScenes(refs: readonly AIContextReference[], data: AIProjectData): Chapter[] {
  const ids = new Set(refs.filter((ref) => ref.type === 'scene').map((ref) => ref.targetId))
  const chapterIds = new Set(
    refs.filter((ref) => ref.type === 'chapter').map((ref) => ref.targetId)
  )
  return data.scenes.filter(
    (scene) => ids.has(scene.id) || Boolean(scene.parentId && chapterIds.has(scene.parentId))
  )
}

function contextThreads(refs: readonly AIContextReference[], data: AIProjectData): PlotThread[] {
  const ids = new Set(refs.filter((ref) => ref.type === 'foreshadowing').map((ref) => ref.targetId))
  return data.threads.filter((thread) => ids.has(thread.id))
}

function sceneRef(scene: Chapter): AIContextReference {
  return {
    id: contextId('scene', scene.id),
    type: 'scene',
    targetId: scene.id,
    title: scene.title
  }
}

function characterRef(character: Character): AIContextReference {
  return {
    id: contextId('character', character.id),
    type: 'character',
    targetId: character.id,
    title: character.name
  }
}

function chapterRef(chapter: Chapter): AIContextReference {
  return {
    id: contextId('chapter', chapter.id),
    type: 'chapter',
    targetId: chapter.id,
    title: chapter.title
  }
}

function threadRef(title: string, id: ID): AIContextReference {
  return {
    id: contextId('foreshadowing', id),
    type: 'foreshadowing',
    targetId: id,
    title
  }
}

function projectRef(project: Project | null): AIContextReference[] {
  return project
    ? [
        {
          id: contextId('project', project.id),
          type: 'project',
          targetId: project.id,
          title: project.title
        }
      ]
    : []
}

function punctuation(text: string): string {
  return text
    .replace(/[ \t]+/g, ' ')
    .replace(/[ \t]*([，。！？；：、])[ \t]*/g, '$1')
    .replace(/，+/g, '，')
    .replace(/。+/g, '。')
    .replace(/！+/g, '！')
    .replace(/？+/g, '？')
    .trim()
}

function soften(text: string): string {
  return punctuation(text)
    .replace(/但是/g, '只是')
    .replace(/因此/g, '所以')
    .replace(/非常/g, '有些')
    .replace(/必须/g, '得')
}

function firstClause(text: string): string {
  return text.split(/[，。！？；]/)[0]?.trim() || text.trim()
}

function sentences(text: string): string[] {
  return punctuation(text)
    .split(/(?<=[。！？；])/)
    .map((sentence) => sentence.trim())
    .filter(Boolean)
}

function scenePurpose(scene: Chapter): string {
  return scene.purpose || scene.summary || tx('尚未填写场景目的', 'no scene purpose yet')
}

interface LineStats {
  lines: TextLine[]
  count: number
  scenes: number
  average: number
}

function characterLineStats(lines: readonly TextLine[], character: Character): LineStats {
  const own = lines.filter((line) => line.type === 'dialogue' && line.characterId === character.id)
  const chapters = [...new Set(own.map((line) => line.chapterId).filter(Boolean))]
  return {
    lines: own,
    count: own.length,
    scenes: chapters.length,
    average:
      own.length === 0
        ? 0
        : Math.round(own.reduce((sum, line) => sum + line.content.length, 0) / own.length)
  }
}

function openThreads(data: AIProjectData): PlotThread[] {
  return data.threads.filter((thread) => thread.status === 'open' || thread.status === 'planned')
}

function truncate(text: string, max: number): string {
  const clean = text.replace(/\s+/g, ' ').trim()
  return clean.length > max ? `${clean.slice(0, max)}…` : clean
}

/* Chat */

export async function mockChatReply(args: {
  prompt: string
  conversationType: string
  refs: readonly AIContextReference[]
  data: AIProjectData
}): Promise<string> {
  const { prompt, refs, data } = args
  await delay(560 + Math.floor(Math.random() * 420))
  const lower = prompt.toLowerCase()
  const selectedCharacters = contextCharacters(refs, data)
  const selectedScenes = contextScenes(refs, data)
  const selectedThreads = contextThreads(refs, data)
  const activeScene = data.scenes.find((scene) => scene.id === data.activeSceneId) ?? null
  const allOpen = openThreads(data)

  const isRoleplay = /模拟|扮演|roleplay|role-play|act as/i.test(lower)
  const isForeshadow = /伏笔|回收|foreshadow|payoff|setup/i.test(lower)
  const isCharacter = /角色|人物|性格|人设|character|persona|consisten/i.test(lower)
  const isDialogue = /对白|台词|对话|语气|口吻|dialogue|line of dialogue|voice/i.test(lower)
  const isPlot = /剧情|情节|故事|节奏|plot|story|pacing|scene/i.test(lower)

  if (isRoleplay) {
    const character = selectedCharacters[0] ?? data.characters[0]
    if (!character) {
      return tx(
        `当前工程还没有角色卡。先在剧本编辑器的右侧「角色卡」中建立角色，我就能按人物设定和你对话。`,
        `This project has no character cards yet. Add one in the Character panel and I can speak in character.`
      )
    }
    const example = lineQuote(data, data.activeLines)
    return tx(
      `（${character.name}${character.speechStyle ? `，语气${truncate(character.speechStyle, 30)}` : ''}）${
        activeScene ? `又是${activeScene.title}。` : ''
      }你想让我说什么？如果按角色卡来，我不会把话一次说尽。${character.profile ? `我记得自己的设定：${truncate(character.profile, 70)}。` : ''}${example ? `\n\n顺便说一句，我刚才在场景里说过：「${example.replace(/^.*?：/, '')}」` : ''}`,
      `(${character.name}${character.speechStyle ? `, ${truncate(character.speechStyle, 30)}` : ''}) ${
        activeScene ? `${activeScene.title} again. ` : ''
      }What do you want me to say? If I stay in character, I will not give everything away at once.${character.profile ? ` I remember my background: ${truncate(character.profile, 70)}.` : ''}${example ? `\n\nBy the way, I said this in the scene: ${q(example.replace(/^.*?：/, ''))}` : ''}`
    )
  }

  if (isForeshadow) {
    const threads = selectedThreads.length ? selectedThreads : allOpen
    if (threads.length === 0) {
      return tx(
        `我检查了「${projectTitle(data)}」的伏笔记录，目前没有处于未回收状态的条目。\n\n可以继续做两件事：\n• 在「伏笔」页补充计划回收场景；\n• 让我对照章节摘要，检查哪些描写可能已经埋下但还没有登记。`,
        `I checked the plot threads in ${q(projectTitle(data))}. None are open right now.\n\nTwo useful next steps:\n• Add planned resolution scenes on the Threads page.\n• Ask me to scan chapter summaries for details that may be setups but are not registered yet.`
      )
    }
    const lines = threads.slice(0, 5).map((thread) => {
      const status = data.chapters.find((chapter) => chapter.id === thread.resolvedChapterId)?.title
      return tx(
        `• ${q(thread.title)}：${truncate(thread.description || '暂无说明', 80)}${status ? `（已回收：${status}）` : '（还没有回收场景）'}`,
        `• ${q(thread.title)}: ${truncate(thread.description || 'No description', 80)}${status ? ` (resolved in ${status})` : ' (no resolution scene)'}`
      )
    })
    return tx(
      `我在当前工程里找到 ${threads.length} 条可能需要关注的伏笔：\n\n${lines.join('\n')}\n\n建议优先处理没有回收场景的条目：先在对应章节补一个回应或反转，再回到伏笔页标记回收。`,
      `I found ${threads.length} plot threads worth checking in this project:\n\n${lines.join('\n')}\n\nStart with the ones without a resolution scene: add a payoff or reversal in a chapter, then mark them resolved on the Threads page.`
    )
  }

  if (isCharacter) {
    const characters = selectedCharacters.length ? selectedCharacters : data.characters.slice(0, 4)
    if (characters.length === 0) {
      return tx(
        `「${projectTitle(data)}」还没有角色卡。先在右侧「角色卡」中建立角色，我就能对照性格、背景和台词风格做一致性检查。`,
        `${q(projectTitle(data))} has no character cards yet. Add characters in the Character panel and I can check personality, background and voice consistency.`
      )
    }
    const bullets = characters.map((character) => {
      const stats = characterLineStats(data.activeLines, character)
      return tx(
        `• ${character.name}：${character.profile ? truncate(character.profile, 60) : '还没有背景设定'}；说话风格：${character.speechStyle || '未填写'}；当前场景台词 ${stats.count} 句。`,
        `• ${character.name}: ${character.profile ? truncate(character.profile, 60) : 'no background yet'}; voice: ${character.speechStyle || 'not set'}; ${stats.count} lines in the open scene.`
      )
    })
    return tx(
      `我对照了角色卡与当前打开场景，先给你一个概览：\n\n${bullets.join('\n')}\n\n初步来看，最值得确认的是「角色卡里写的说话方式」和「实际台词」是否一致。你可以把具体台词或场景关联给我，我再逐句检查。`,
      `I compared the character cards with the open scene. A quick overview:\n\n${bullets.join('\n')}\n\nThe main thing to verify is whether the voice described on each card matches the actual dialogue. Attach a scene or paste lines and I can check them line by line.`
    )
  }

  if (isDialogue) {
    const character = selectedCharacters[0] ?? data.characters[0]
    const quote = lineQuote(
      data,
      data.activeLines,
      (line) => !character || line.characterId === character.id
    )
    if (quote) {
      return tx(
        `我看了当前场景里的这句台词：\n\n${quote}\n\n可以试一个更自然的版本：\n\n${soften(quote)}\n\n这样调整减少了书面语的转折，语气更贴近现场。${character?.speechStyle ? `另外，${character.name}的设定是「${character.speechStyle}」，后面可以再强化这个特征。` : ''}`,
        `Here is a line from the open scene:\n\n${quote}\n\nA more natural version:\n\n${soften(quote)}\n\nThis softens the written connectors and brings it closer to the moment.${character?.speechStyle ? ` The card describes ${character.name}'s voice as ${q(character.speechStyle)}, so we can lean into that next.` : ''}`
      )
    }
    return tx(
      `把你想优化的对白片段贴进来，或者先在编辑器中打开一个场景。我会保留信息量，重点调整停顿、语气和角色辨识度。\n\n如果对白属于某个角色，也可以直接把角色卡关联到上下文，我会按它的说话风格来处理。`,
      `Paste the dialogue you want to improve, or open a scene in the editor. I will keep the information intact and focus on rhythm, tone and character voice.\n\nIf the lines belong to a character, attach their card to the context and I will match the voice.`
    )
  }

  if (isPlot) {
    const scenes = selectedScenes.length
      ? selectedScenes
      : activeScene
        ? [activeScene]
        : data.scenes.slice(0, 4)
    if (scenes.length === 0) {
      return tx(
        `「${projectTitle(data)}」还没有场景。先建立章节和场景，我就能基于真实结构做剧情分析。`,
        `${q(projectTitle(data))} has no scenes yet. Create chapters and scenes first, then I can analyze the actual structure.`
      )
    }
    const lines = scenes
      .slice(0, 5)
      .map((scene, index) =>
        tx(
          `${index + 1}. ${scene.title}：${scenePurpose(scene)}`,
          `${index + 1}. ${scene.title}: ${scenePurpose(scene)}`
        )
      )
    return tx(
      `基于当前场景与工程结构，我看到这样的推进：\n\n${lines.join('\n')}\n\n目前比较适合加强的是场景之间的因果衔接：让每个场景的结尾留下一个未解决的问题，下一场先回应它，再抛出新的压力。这样节奏会更紧。`,
      `From the current scenes and project structure, here is the flow:\n\n${lines.join('\n')}\n\nA good next improvement is causal linking: end each scene with an open question, answer it early in the next scene, then add new pressure. That tightens the pacing.`
    )
  }

  const names = refs.map((ref) => ref.title).slice(0, 6)
  return tx(
    `我在「${projectTitle(data)}」里读到 ${data.scenes.length} 个场景、${data.characters.length} 个角色和 ${data.threads.length} 条伏笔记录。\n\n${names.length ? `当前关联的资料：${names.join('、')}。` : '当前还没有关联项目资料。'}你可以让我：\n• 分析某一场的节奏；\n• 对照角色卡检查台词；\n• 找出尚未回收的伏笔；\n• 基于现有场景续写一段。\n\n告诉我从哪一项开始就好。`,
    `In ${q(projectTitle(data))} I can see ${data.scenes.length} scenes, ${data.characters.length} characters and ${data.threads.length} plot threads.\n\n${names.length ? `Attached context: ${names.join(', ')}.` : 'No project context is attached yet.'} You can ask me to:\n• analyze the pacing of a scene;\n• check dialogue against a character card;\n• find unresolved plot threads;\n• continue a scene from the existing material.\n\nTell me where to start.`
  )
}

/* Tools */

function toolSource(args: { input: string; data: AIProjectData }): string {
  const input = args.input.trim()
  if (input) return input
  return formatSceneText(args.data.activeLines, args.data.characters, {
    stage: tx('演出', 'Stage'),
    narration: tx('旁白', 'Narration')
  })
}

function expandText(
  text: string,
  scene: Chapter | null,
  character: Character | undefined,
  variant: number
): string {
  const details = [
    tx(
      '空气里有一点潮气，远处的声响把这句话衬得更轻。',
      'There is a little dampness in the air; a distant sound makes the line feel lighter.'
    ),
    tx(
      '她没有马上接话，视线停在对方肩后。',
      'She does not answer at once; her gaze rests somewhere behind the other person.'
    ),
    tx(
      '光从侧面落下来，刚好照出指尖的停顿。',
      'Light falls from the side, catching the pause in their fingers.'
    )
  ]
  return `${text}\n\n${details[variant % details.length]}${scene ? tx(`（${scene.title}）`, ` (${scene.title})`) : ''}${character ? tx(`\n${character.name}轻轻吸了一口气，把没说完的部分咽了回去。`, `\n${character.name} takes a small breath and swallows the rest of the sentence.`) : ''}`
}

function continueText(
  source: string,
  data: AIProjectData,
  character: Character | undefined,
  variant: number
): string {
  const byName = new Map(data.characters.map((item) => [item.name.trim(), item]))
  const lastSpeaker = source
    .split(/\r?\n/)
    .map((line) => line.trim())
    .reverse()
    .map((line) => /^([^：:]{1,24})[：:]/.exec(line)?.[1]?.trim())
    .find((name): name is string => Boolean(name && byName.has(name)))
  const speaker = (lastSpeaker ? byName.get(lastSpeaker) : undefined) ?? character
  const name = speaker?.name ?? tx('她', 'She')
  const beats = [
    tx(
      '没有立刻接话，目光停在刚才那句话上。',
      ' does not answer at once and keeps looking at the last line.'
    ),
    tx(
      '把手里的东西放下，像是在确认刚才听到的内容。',
      ' puts down what they are holding, as if checking what was just said.'
    ),
    tx(
      '轻轻吸了一口气，声音比刚才低了一点。',
      ' takes a small breath and speaks a little lower than before.'
    )
  ]
  const replies = [
    tx('……你刚才说的，是认真的吗？', '...Were you serious about what you just said?'),
    tx('如果是真的，我想再听你说一遍。', 'If that is true, I want to hear it again.'),
    tx(
      '别急着回答。先告诉我，你为什么会这么想。',
      'Do not answer yet. First tell me why you think so.'
    )
  ]
  const beat = `${name}${beats[variant % beats.length]}`
  const reply = replies[variant % replies.length]
  const line = lang() === 'zh' ? `${name}：“${reply}”` : `${name}: "${reply}"`
  return `${beat}\n${line}`
}

function condenseText(text: string): string {
  return sentences(text)
    .map((sentence) => firstClause(sentence))
    .filter(Boolean)
    .join('。')
    .replace(/。$/, '。')
}

function rewriteText(text: string, variant: number): string {
  return sentences(text)
    .map((sentence) => {
      const body = sentence.replace(/[。！？；]$/, '')
      const comma = body.indexOf('，')
      if (comma > 0) {
        const left = body.slice(0, comma)
        const right = body.slice(comma + 1)
        return variant % 2 === 0 ? `${right}，${left}。` : `${left}，${right}。`
      }
      return body + '。'
    })
    .join('')
}

function toneText(text: string, variant: number): string {
  const prefixes = [
    tx('（压低声音）', '(lowering their voice) '),
    tx('（笑了一下）', '(with a small laugh) '),
    tx('（停顿片刻）', '(after a pause) ')
  ]
  return `${prefixes[variant % prefixes.length]}${text}`
}

function dialogueVariant(text: string, character: Character | undefined, variant: number): string {
  const cleaned = soften(text)
  const beats = [
    tx('对方没有立刻回答。', 'The other person does not answer immediately.'),
    tx('这句话说完，房间里安静了一拍。', 'After the line, the room goes quiet for a beat.'),
    tx('她把视线移开，又移回来。', 'They look away, then back.')
  ]
  const voice = character?.speechStyle
    ? tx(`（${character.speechStyle}）`, ` (${character.speechStyle})`)
    : ''
  return `${cleaned}${voice}\n${beats[variant % beats.length]}`
}

function plotIdea(
  data: AIProjectData,
  source: string,
  options: AIToolOptions,
  variant: number,
  toolId: AIToolId
): string {
  const character = data.characters[variant % Math.max(1, data.characters.length)]
  const scenes = data.scenes
  const scene = scenes[variant % Math.max(1, scenes.length)]
  const other = data.characters[(variant + 1) % Math.max(1, data.characters.length)]
  const strength = options.strength
  const seed = source
    ? truncate(source, 100)
    : tx('当前工程的整体走向', 'the current direction of the project')
  const ideas = [
    tx(
      `从「${seed}」出发，可以让${character?.name ?? '主角'}在${scene?.title ?? '下一场'}遇到一个与目标相反的选择。表面上是小麻烦，实际会牵动主线：${character?.name ?? '主角'}第一次必须在两件重要的事之间放弃一件。`,
      `Starting from ${q(seed)}, put ${character?.name ?? 'the protagonist'} in ${scene?.title ?? 'the next scene'} before a choice that points away from the goal. It looks small, but it pulls the main thread: for the first time they must give up one important thing for another.`
    ),
    tx(
      `可以安排${other?.name ?? '另一个角色'}带来一条错误信息，让${character?.name ?? '主角'}据此行动。误判制造冲突，也为主线埋伏笔：读者会先看到后果，再回头理解原因。`,
      `Have ${other?.name ?? 'another character'} bring false information that drives ${character?.name ?? 'the protagonist'} to act. The misjudgement creates conflict and plants a thread: readers see the consequence before the cause.`
    ),
    tx(
      `${scene?.title ?? '下一场'}可以从一个日常细节开始，让气氛先松下来，再用一件旧物把过去拉回现场。${character?.name ?? '主角'}越努力维持平静，裂缝越明显。`,
      `${scene?.title ?? 'The next scene'} can start with an ordinary detail, let the mood relax, then pull the past back in through an old object. The harder ${character?.name ?? 'the protagonist'} tries to stay calm, the more visible the crack.`
    )
  ]
  if (toolId === 'conflict' && strength === 'strong') {
    ideas[variant % ideas.length] = tx(
      `让冲突发生在${character?.name ?? '主角'}最不想失去的东西上：不是直接夺走，而是逼他亲手做选择。${scene?.title ?? '这一场'}结束时，关系必须发生不可逆的变化。`,
      `Put the conflict on what ${character?.name ?? 'the protagonist'} least wants to lose: do not take it away, force them to choose. By the end of ${scene?.title ?? 'the scene'}, the relationship must change irreversibly.`
    )
  }
  return ideas[variant % ideas.length]
}

export async function mockToolResults(args: {
  toolId: AIToolId
  input: string
  options: AIToolOptions
  data: AIProjectData
  refs: readonly AIContextReference[]
}): Promise<AIToolResult[]> {
  await delay(620 + Math.floor(Math.random() * 380))
  const { toolId, options, data, refs } = args
  const source = toolSource({ input: args.input, data })
  if (!source.trim()) return []
  const selected = contextCharacters(refs, data)
  const character =
    data.characters.find((c) => c.id === options.characterId) ?? selected[0] ?? data.characters[0]
  const scene = data.scenes.find((s) => s.id === data.activeSceneId) ?? data.scenes[0] ?? null
  const count = Math.max(1, Math.min(3, options.count))
  const results: AIToolResult[] = []

  for (let variant = 0; variant < count; variant++) {
    let content: string
    switch (toolId) {
      case 'polish':
        content = `${soften(source)}${variant ? `\n\n${tx('停顿比解释更有力。', 'The pause says more than the explanation.')}` : ''}`
        break
      case 'expand':
        content = expandText(source, scene, character, variant)
        break
      case 'condense':
        content = condenseText(source)
        if (variant === 1) content = sentences(source).slice(0, 2).join('')
        if (variant === 2) content = firstClause(source)
        break
      case 'rewrite':
        content = rewriteText(source, variant)
        break
      case 'tone':
        content = toneText(source, variant)
        break
      case 'continue':
        content = continueText(source, data, character, variant)
        break
      case 'dialoguePolish':
        content = dialogueVariant(source, character, variant)
        break
      case 'voiceTune':
        content = `${source}\n\n${
          character?.speechStyle
            ? tx(
                `按${character.name}的风格，可以换成更「${character.speechStyle}」的说法：`,
                `In ${character.name}'s voice (${character.speechStyle}), try:`
              )
            : tx('可以换成更贴合人物的说法：', 'A closer version in their voice:')
        }\n${soften(source)}`
        break
      case 'multiVersion':
        content = dialogueVariant(source, character, variant)
        break
      case 'emotion':
        content = `${tx('（情绪变化）', '(emotion shift) ')}${toneText(source, variant)}`
        break
      case 'naturalness':
        content = `${soften(source).replace(/于是|接着|然后/g, tx('紧跟着', 'then'))}${variant ? `\n${tx('——这样是不是更像随口说出来的？', '—does that sound more like something said in the moment?')}` : ''}`
        break
      case 'inspiration':
      case 'sceneIdea':
      case 'conflict':
      case 'outlineAdvice':
      case 'continuity':
        content = plotIdea(data, source, options, variant, toolId)
        break
      default:
        content = source
    }
    results.push({ id: crypto.randomUUID(), content: content.trim() })
  }
  return results
}

/* Analysis */

export async function mockAnalysis(args: {
  taskId: AIAnalysisTaskId
  data: AIProjectData
  lines?: readonly ScriptLine[]
}): Promise<AIAnalysisResult[]> {
  await delay(720 + Math.floor(Math.random() * 420))
  const { taskId, data } = args
  const lines = args.lines ?? []
  const results: AIAnalysisResult[] = []
  const now = new Date().toISOString()

  const add = (
    severity: AISeverity,
    title: string,
    description: string,
    references: AIContextReference[],
    suggestions: string[],
    quote?: string
  ): void => {
    if (results.length >= 8) return
    results.push({
      id: crypto.randomUUID(),
      taskId,
      type: taskId,
      title,
      description,
      severity,
      references,
      suggestions,
      quote,
      createdAt: now
    })
  }

  const firstScene = data.scenes[0]

  if (taskId === 'logic') {
    const missingSummary = data.scenes.filter((scene) => !scene.summary?.trim())
    if (missingSummary.length) {
      const scene = missingSummary[0]
      add(
        'warning',
        tx(`场景「${scene.title}」缺少摘要`, `Scene ${q(scene.title)} has no summary`),
        tx(
          `场景摘要是 AI 和理解剧情走向的重要依据。「${scene.title}」目前没有摘要，后续很难判断它与前后场景的因果关系。`,
          `Scene summaries are a key reference for understanding the story. ${q(scene.title)} has none, so it is hard to judge how it connects to the surrounding scenes.`
        ),
        [sceneRef(scene)],
        [
          tx(
            '用一句话补上这场戏的结果，以及它改变了什么。',
            'Add one sentence about the outcome and what it changes.'
          ),
          tx(
            '检查这场是否真的推动了主线，而不只是气氛描写。',
            'Check whether the scene advances the main line rather than only setting mood.'
          )
        ]
      )
    }
    const emptyChapters = data.chapters.filter(
      (chapter) =>
        chapter.kind === 'chapter' && !data.scenes.some((scene) => scene.parentId === chapter.id)
    )
    if (emptyChapters.length) {
      const chapter = emptyChapters[0]
      add(
        'suggestion',
        tx(`章节「${chapter.title}」还没有场景`, `Chapter ${q(chapter.title)} has no scenes`),
        tx(
          '空的章节会让阅读顺序和导出结果出现断点。可以补一个过渡场景，或把该章节合并到相邻章节。',
          'An empty chapter creates a gap in reading order and exports. Add a transition scene or merge it into a neighbouring chapter.'
        ),
        [chapterRef(chapter)],
        [tx('为本章补一个场景，或删除本章。', 'Add a scene or remove the chapter.')]
      )
    }
    if (results.length === 0) {
      add(
        'suggestion',
        tx('剧情逻辑没有发现明显断点', 'No obvious logic gaps found'),
        tx(
          `当前工程的 ${data.scenes.length} 个场景都有基本信息，因果链暂时完整。可以继续补充场景目的，让分析更准确。`,
          `All ${data.scenes.length} scenes have basic information and the causal chain looks complete. Filling in scene purposes would make the analysis sharper.`
        ),
        projectRef(data.project),
        [
          tx(
            '为每个场景补一句「这场之后，什么发生了变化」。',
            'For each scene, note what changed afterwards.'
          )
        ]
      )
    }
  }

  if (taskId === 'characterConsistency') {
    const characters = data.characters
    for (const character of characters.slice(0, 4)) {
      const stats = characterLineStats(lines, character)
      if (!character.speechStyle?.trim()) {
        add(
          'warning',
          tx(`${character.name}缺少说话风格`, `${character.name} has no voice description`),
          tx(
            `${character.name}有 ${stats.count} 句已保存的台词，但角色卡里没有填写说话风格。后续 AI 很难判断语言是否一致。`,
            `${character.name} has ${stats.count} saved lines but no voice description on the card. Consistency will be hard to judge.`
          ),
          [characterRef(character)],
          [
            tx(
              '补充句式、用词和称呼习惯，例如「短句、少用敬语」。',
              'Add sentence patterns, vocabulary and forms of address.'
            )
          ]
        )
      } else {
        const quote = lineQuote(data, lines, (line) => line.characterId === character.id)
        add(
          'suggestion',
          tx(
            `${character.name}的语言风格可以进一步区分`,
            `${character.name}'s voice can be sharpened`
          ),
          tx(
            `角色卡设定为「${truncate(character.speechStyle, 70)}」。建议在每场关键对白中至少保留一个只属于这个角色的表达习惯。`,
            `The card describes the voice as ${q(truncate(character.speechStyle, 70))}. Keep at least one signature expression per key scene.`
          ),
          [characterRef(character)],
          [
            tx(
              '为角色整理 3 个口头禅或句式，重复时自然强化辨识度。',
              'List three signature phrases or sentence patterns.'
            )
          ],
          quote
        )
      }
    }
    if (characters.length === 0) {
      add(
        'suggestion',
        tx('还没有角色卡', 'No character cards yet'),
        tx(
          '添加角色卡后，可以对照已保存台词检查性格与语言风格。',
          'Add character cards to compare personality and voice against saved lines.'
        ),
        projectRef(data.project),
        [tx('先建立主要角色卡。', 'Create the main character cards first.')]
      )
    }
  }

  if (taskId === 'relations') {
    const byScene = new Map<ID, Set<ID>>()
    for (const line of lines) {
      if (line.type !== 'dialogue' || !line.characterId) continue
      const set = byScene.get(line.chapterId) ?? new Set<ID>()
      set.add(line.characterId)
      byScene.set(line.chapterId, set)
    }
    const pairs = new Map<string, { ids: ID[]; scenes: ID[] }>()
    for (const [sceneId, ids] of byScene) {
      const list = [...ids]
      for (let i = 0; i < list.length; i++) {
        for (let j = i + 1; j < list.length; j++) {
          const key = [list[i], list[j]].sort().join('|')
          const item = pairs.get(key) ?? { ids: [list[i], list[j]], scenes: [] }
          item.scenes.push(sceneId)
          pairs.set(key, item)
        }
      }
    }
    const ranked = [...pairs.values()].sort((a, b) => b.scenes.length - a.scenes.length).slice(0, 2)
    for (const pair of ranked) {
      const a = data.characters.find((character) => character.id === pair.ids[0])
      const b = data.characters.find((character) => character.id === pair.ids[1])
      if (!a || !b) continue
      const scenes = pair.scenes
        .map((id) => data.chapters.find((chapter) => chapter.id === id))
        .filter((scene): scene is Chapter => Boolean(scene))
      add(
        'suggestion',
        tx(
          `${a.name}与${b.name}的关系可以更有层次`,
          `${a.name} and ${b.name} could have more layers`
        ),
        tx(
          `两人共同出现在 ${scenes.length} 个场景中，但目前主要靠对白数量体现关系。可以补一次「关系发生变化」的场景，让观众看到信任或距离的移动。`,
          `They share ${scenes.length} scenes, but the relationship is mostly carried by line count. Add one scene where the relationship shifts so the audience sees trust or distance move.`
        ),
        [characterRef(a), characterRef(b), ...scenes.slice(0, 2).map((scene) => sceneRef(scene))],
        [
          tx(
            '为两人的关系写一个「之前 / 之后」的对照。',
            'Write a before/after contrast for the relationship.'
          )
        ]
      )
    }
    if (ranked.length === 0) {
      const thread = data.threads.find((item) => item.characterIds.length >= 2)
      if (thread) {
        const names = thread.characterIds
          .map((id) => data.characters.find((c) => c.id === id)?.name)
          .filter(Boolean)
        add(
          'suggestion',
          tx(`人物关系还没有在剧本中展开`, `The relationship is not in the script yet`),
          tx(
            `伏笔「${thread.title}」关联了 ${names.join('、') || '多个角色'}，但没有找到共同出场的已保存台词。可以安排一场直接交锋。`,
            `The thread ${q(thread.title)} links ${names.join(', ') || 'several characters'}, but no shared saved dialogue was found. Consider a direct confrontation.`
          ),
          [
            threadRef(thread.title, thread.id),
            ...data.characters
              .filter((c) => thread.characterIds.includes(c.id))
              .slice(0, 2)
              .map(characterRef)
          ],
          [
            tx(
              '把关系目标写成一句可验证的话：例如「从合作到互不信任」。',
              'State the relational arc as a testable line, e.g. from cooperation to distrust.'
            )
          ]
        )
      } else {
        add(
          'suggestion',
          tx('暂时无法建立人物关系网络', 'Not enough data for a relationship map'),
          tx(
            '需要至少两个角色在同一场景中拥有已保存台词。',
            'At least two characters need saved dialogue in the same scene.'
          ),
          projectRef(data.project),
          [
            tx(
              '先为主角与关键配角写一场对话。',
              'Write a dialogue between the protagonist and a key supporting character.'
            )
          ]
        )
      }
    }
  }

  if (taskId === 'foreshadowing') {
    const open = openThreads(data)
    for (const thread of open.slice(0, 4)) {
      const planned = data.chapters.find((chapter) => chapter.id === thread.plannedChapterId)
      add(
        planned ? 'critical' : 'warning',
        tx(`伏笔「${thread.title}」尚未回收`, `Plot thread ${q(thread.title)} is unresolved`),
        planningText(thread.title, planned?.title, thread.description),
        [threadRef(thread.title, thread.id), ...(planned ? [chapterRef(planned)] : [])],
        [
          tx(
            '在计划章节补一个明确的回应，再标记为已回收。',
            'Add an explicit payoff in the planned chapter, then mark it resolved.'
          ),
          tx(
            '如果这条伏笔不再需要，可以改为「已放弃」以保持记录干净。',
            'If it is no longer needed, mark it abandoned to keep the record clean.'
          )
        ]
      )
    }
    if (open.length === 0) {
      add(
        'suggestion',
        tx('伏笔记录目前是干净的', 'The thread board is clean'),
        tx(
          `没有处于未回收状态的伏笔。可以进一步检查章节摘要中是否还有未登记的埋设。`,
          `There are no open plot threads. You can still scan chapter summaries for setups that are not registered.`
        ),
        projectRef(data.project),
        [
          tx(
            '为新埋设建立伏笔条目，并指定计划回收场景。',
            'Create thread entries for new setups and assign a planned payoff.'
          )
        ]
      )
    }
  }

  if (taskId === 'timeline') {
    const withoutTime = data.scenes.filter((scene) => !scene.storyTime.trim())
    if (withoutTime.length) {
      add(
        'warning',
        tx('部分场景没有故事时间', 'Some scenes have no story time'),
        tx(
          `有 ${withoutTime.length} 个场景未填写故事时间，时间线无法准确排序。`,
          `${withoutTime.length} scenes have no story time, so the timeline cannot be ordered accurately.`
        ),
        withoutTime.slice(0, 3).map((scene) => sceneRef(scene)),
        [
          tx(
            '至少填写「第几天 / 时段」，例如「第三天 · 夜」。',
            'Use at least day and time of day, e.g. Day 3 · night.'
          )
        ]
      )
    }
    const duplicateGroups = new Map<string, Chapter[]>()
    for (const scene of data.scenes) {
      const time = scene.storyTime.trim()
      if (!time) continue
      duplicateGroups.set(time, [...(duplicateGroups.get(time) ?? []), scene])
    }
    for (const [time, scenes] of duplicateGroups) {
      if (scenes.length < 2) continue
      add(
        'suggestion',
        tx(`同一时间有 ${scenes.length} 个场景`, `${scenes.length} scenes share the same time`),
        tx(
          `「${time}」被多个场景使用：${scenes.map((s) => s.title).join('、')}。如果它们是并行动作，建议在备注中注明先后；如果不是，需要拆分时间。`,
          `${q(time)} is used by ${scenes.map((s) => s.title).join(', ')}. If they happen in parallel, note the order; otherwise split the time.`
        ),
        scenes.slice(0, 3).map((scene) => sceneRef(scene)),
        [
          tx(
            '为并行动作标注「同时」或「稍后」。',
            'Mark parallel moments as simultaneous or slightly later.'
          )
        ]
      )
      break
    }
    if (results.length === 0 && firstScene) {
      add(
        'suggestion',
        tx('时间线暂时没有冲突', 'No timeline conflicts found'),
        tx(
          `已检查 ${data.scenes.filter((scene) => scene.storyTime.trim()).length} 个带故事时间的场景，顺序和标注看起来一致。`,
          `Checked ${data.scenes.filter((scene) => scene.storyTime.trim()).length} scenes with story time; the order and labels look consistent.`
        ),
        data.scenes
          .filter((scene) => scene.storyTime.trim())
          .slice(0, 3)
          .map((scene) => sceneRef(scene)),
        [tx('继续为新增场景填写故事时间。', 'Keep filling in story time for new scenes.')]
      )
    }
  }

  if (taskId === 'pacing') {
    const counts = data.scenes.map((scene) => scene.wordCount)
    const average = counts.length ? counts.reduce((sum, n) => sum + n, 0) / counts.length : 0
    const long = data.scenes.find((scene) => scene.wordCount > Math.max(600, average * 2.2))
    if (long) {
      add(
        'suggestion',
        tx(`场景「${long.title}」篇幅偏长`, `Scene ${q(long.title)} is long`),
        tx(
          `这个场景有 ${long.wordCount} 字，明显高于工程平均的 ${Math.round(average)} 字。可以检查是否包含两段可以拆开的动作，或删去重复信息。`,
          `It has ${long.wordCount} words, well above the project average of ${Math.round(average)}. Check whether it contains two beats that could split, or repeated information.`
        ),
        [sceneRef(long)],
        [
          tx('尝试在冲突升级处切成两场。', 'Try splitting at the escalation point.'),
          tx('检查每段是否都改变了人物处境。', 'Check whether every beat changes the situation.')
        ]
      )
    }
    const short = data.scenes.find((scene) => scene.wordCount > 0 && scene.wordCount < 40)
    if (short) {
      add(
        'warning',
        tx(`场景「${short.title}」篇幅过短`, `Scene ${q(short.title)} is very short`),
        tx(
          `这个场景只有 ${short.wordCount} 字，可能缺少动作或反应。如果它只是一句过渡，可以考虑合并进相邻场景。`,
          `It has only ${short.wordCount} words and may lack action or reaction. If it is only a transition, merge it into a neighbouring scene.`
        ),
        [sceneRef(short)],
        [
          tx('补一个动作或情绪反应。', 'Add an action or emotional reaction.'),
          tx('也可以合并到相邻场景。', 'Or merge it into a nearby scene.')
        ]
      )
    }
    if (results.length === 0) {
      add(
        'suggestion',
        tx('整体节奏比较均匀', 'Pacing looks even'),
        tx(
          `当前 ${data.scenes.length} 个场景没有明显过长或过短的条目。可以进一步检查连续三个场景是否都在做同一件事。`,
          `None of the ${data.scenes.length} scenes is clearly too long or too short. Check whether three consecutive scenes do the same job.`
        ),
        projectRef(data.project),
        [
          tx(
            '把连续的铺垫场景压缩，让冲突更早出现。',
            'Compress consecutive setup scenes so conflict arrives sooner.'
          )
        ]
      )
    }
  }

  if (taskId === 'plotHoles') {
    const chapterIds = new Set(data.chapters.map((chapter) => chapter.id))
    const broken = lines.filter((line) => {
      if (line.type === 'jump')
        return Boolean(line.jumpTargetChapterId && !chapterIds.has(line.jumpTargetChapterId))
      if (line.type === 'choice') {
        return (line.options ?? []).some(
          (option) => option.targetChapterId && !chapterIds.has(option.targetChapterId)
        )
      }
      return false
    })
    if (broken.length) {
      add(
        'critical',
        tx('存在指向已删除场景的分支', 'A branch points to a deleted scene'),
        tx(
          `已保存的剧本中有 ${broken.length} 行跳转或选项指向不存在的场景。导出或实际阅读时会走到空白处。`,
          `${broken.length} saved jump or choice lines point to scenes that no longer exist. They will lead nowhere when read or exported.`
        ),
        broken.slice(0, 2).map((line) => {
          const scene = data.chapters.find((chapter) => chapter.id === line.chapterId)
          return scene
            ? sceneRef(scene)
            : {
                id: contextId('project', data.project?.id ?? 'project'),
                type: 'project',
                targetId: data.project?.id ?? '',
                title: projectTitle(data)
              }
        }),
        [
          tx(
            '在编辑器中把失效跳转重新指向现有场景。',
            'Repoint the broken target to an existing scene in the editor.'
          )
        ],
        broken[0] ? lineText(data, broken[0]) : undefined
      )
    }
    const noPurpose = data.scenes.filter((scene) => !scene.purpose.trim() && !scene.summary?.trim())
    if (noPurpose.length) {
      const scene = noPurpose[0]
      add(
        'warning',
        tx(
          `场景「${scene.title}」缺少叙事目的`,
          `Scene ${q(scene.title)} has no narrative purpose`
        ),
        tx(
          '没有场景目的时，很难判断这场戏是否必要，也容易在后续修改中丢失功能。建议用一句话写明它推动的冲突或关系变化。',
          'Without a purpose it is hard to tell whether the scene is necessary, and later revisions can lose its function. Write one sentence about the conflict or relational change it advances.'
        ),
        [sceneRef(scene)],
        [
          tx(
            '填写场景目的，并检查它是否可以被合并。',
            'Fill in the purpose and check whether it can be merged.'
          )
        ]
      )
    }
    if (results.length === 0) {
      add(
        'suggestion',
        tx('没有发现明显的剧情漏洞', 'No obvious plot holes found'),
        tx(
          `已检查 ${lines.length} 行已保存剧本与 ${data.scenes.length} 个场景的分支和目的。接下来可以重点检查人物动机是否充分。`,
          `Checked ${lines.length} saved lines and ${data.scenes.length} scenes for broken branches and missing purposes. Next, review whether character motivations are strong enough.`
        ),
        projectRef(data.project),
        [
          tx(
            '为主要转折补一个「为什么现在发生」的理由。',
            'For each major turn, add why it happens now.'
          )
        ]
      )
    }
  }

  return results
}

function planningText(title: string, planned: string | undefined, description: string): string {
  if (lang() === 'en') {
    return `The thread ${q(title)} is still open.${planned ? ` The planned payoff was ${q(planned)}.` : ' No payoff scene is planned.'} ${truncate(description, 80)}`
  }
  return `伏笔「${title}」仍处于未回收状态。${planned ? `计划回收场景是「${planned}」，但还没有标记完成。` : '还没有指定回收场景。'}${description ? `当前记录：${truncate(description, 80)}` : ''}`
}

/* Role analysis */

export async function mockRoleReport(args: {
  fnId: AIRoleFunctionId
  characters: Character[]
  data: AIProjectData
  lines?: readonly ScriptLine[]
}): Promise<AIRoleReport> {
  await delay(760 + Math.floor(Math.random() * 360))
  const { fnId, characters, data } = args
  const lines = args.lines ?? []
  const now = new Date().toISOString()
  const names = characters.map((character) => character.name).join('、')

  if (fnId === 'setting') {
    const sections: AIRoleReportSection[] = characters.map((character) => {
      const stats = characterLineStats(lines, character)
      const scenes = [...new Set(stats.lines.map((line) => line.chapterId))]
        .map((id) => data.chapters.find((chapter) => chapter.id === id)?.title)
        .filter(Boolean)
      return {
        title: character.name,
        body: character.profile
          ? character.profile
          : tx(
              '角色卡里还没有填写背景设定。可以从身份、目标、恐惧和秘密四个角度补充。',
              'The card has no background yet. Add identity, goal, fear and secret.'
            ),
        bullets: [
          tx(
            `自称：${character.firstPerson || '未填写'}`,
            `Self-reference: ${character.firstPerson || 'not set'}`
          ),
          tx(
            `说话风格：${character.speechStyle || '未填写'}`,
            `Voice: ${character.speechStyle || 'not set'}`
          ),
          tx(`已保存台词：${stats.count} 句`, `Saved lines: ${stats.count}`),
          scenes.length
            ? tx(
                `出场场景：${scenes.slice(0, 3).join('、')}`,
                `Scenes: ${scenes.slice(0, 3).join(', ')}`
              )
            : tx('出场场景：暂无', 'Scenes: none yet')
        ]
      }
    })
    return {
      title: tx(`角色设定分析 · ${names}`, `Character setting analysis · ${names}`),
      summary: tx(
        `我读取了 ${characters.length} 张角色卡及其已保存台词，整理出目前最稳定的设定特征。建议把「目标」「恐惧」「秘密」补成可被剧情验证的句子。`,
        `I read ${characters.length} character cards and their saved dialogue, then grouped the most stable traits. Make goals, fears and secrets concrete enough to be tested by the plot.`
      ),
      sections,
      createdAt: now
    }
  }

  if (fnId === 'consistency') {
    const sections: AIRoleReportSection[] = []
    for (const character of characters) {
      const stats = characterLineStats(lines, character)
      const quotes = stats.lines.slice(0, 3).map((line) => `「${line.content}」`)
      sections.push({
        title: character.name,
        body: stats.count
          ? tx(
              `角色卡与 ${stats.count} 句已保存台词完成了对照。整体没有发现明显的性格反转，但语言风格的一致性还可以更稳定。`,
              `Compared the card with ${stats.count} saved lines. No clear personality reversal, but the voice could be more consistent.`
            )
          : tx(
              '还没有可对照的已保存台词。先写一场该角色的对话，再运行检查会更准确。',
              'No saved dialogue to compare yet. Write one scene for this character first.'
            ),
        bullets: [
          tx(
            `角色卡性格：${character.profile ? truncate(character.profile, 80) : '未填写'}`,
            `Card personality: ${character.profile ? truncate(character.profile, 80) : 'not set'}`
          ),
          tx(
            `角色卡说话风格：${character.speechStyle || '未填写'}`,
            `Card voice: ${character.speechStyle || 'not set'}`
          ),
          quotes.length
            ? tx(`实际台词：${quotes.join(' ')}`, `Actual lines: ${quotes.join(' ')}`)
            : tx('实际台词：暂无', 'Actual lines: none'),
          tx(
            '建议每个角色保留一个稳定的句式或口头禅。',
            'Keep one signature pattern or phrase per character.'
          )
        ]
      })
    }
    return {
      title: tx(`角色一致性检查 · ${names}`, `Character consistency check · ${names}`),
      summary: tx(
        '检查重点不是「角色做了什么」，而是「角色为什么会这样做、为什么这样说话」。目前的结果来自角色卡与已保存台词的静态对照，后续接入真实模型后可逐句给出判断。',
        'The focus is not what a character does, but why they do and say it. These results compare cards with saved lines statically; a real model can judge line by line later.'
      ),
      sections,
      createdAt: now
    }
  }

  if (fnId === 'language') {
    const sections: AIRoleReportSection[] = characters.map((character) => {
      const stats = characterLineStats(lines, character)
      const quotes = stats.lines.slice(0, 4).map((line) => line.content)
      const endings = stats.lines.reduce<Record<string, number>>((acc, line) => {
        const end = line.content.trim().slice(-1)
        if (end) acc[end] = (acc[end] ?? 0) + 1
        return acc
      }, {})
      const common = Object.entries(endings)
        .sort((a, b) => b[1] - a[1])
        .slice(0, 2)
        .map(([end, count]) => `${end} ×${count}`)
      return {
        title: character.name,
        body: stats.count
          ? tx(
              `已分析 ${stats.count} 句台词，平均长度 ${stats.average} 字。整体语感${stats.average <= 12 ? '偏短促，适合用停顿制造压力' : '偏舒展，适合承载信息和态度变化'}。`,
              `Analyzed ${stats.count} lines with an average length of ${stats.average} characters. The rhythm feels ${stats.average <= 12 ? 'short and pressuring' : 'expansive and information-rich'}.`
            )
          : tx(
              '还没有已保存台词，暂时无法提取语言特征。',
              'No saved lines yet, so voice features cannot be extracted.'
            ),
        bullets: [
          tx(
            `常用表达：${common.length ? common.join('、') : '暂未形成明显模式'}`,
            `Common patterns: ${common.length ? common.join(', ') : 'no clear pattern yet'}`
          ),
          tx(
            `角色卡说话风格：${character.speechStyle || '未填写'}`,
            `Card voice: ${character.speechStyle || 'not set'}`
          ),
          quotes.length
            ? tx(
                `风格样本：${quotes.slice(0, 2).join(' / ')}`,
                `Samples: ${quotes.slice(0, 2).join(' / ')}`
              )
            : tx('风格样本：暂无', 'Samples: none'),
          tx(
            '对不同人物的说话差异，需要至少两场对手戏样本。',
            'Differences by listener need at least two dialogue scenes.'
          )
        ]
      }
    })
    return {
      title: tx(`角色语言风格分析 · ${names}`, `Character voice analysis · ${names}`),
      summary: tx(
        '语言分析基于已保存台词的字数、结尾习惯和抽样表达。它的价值在于稳定角色的辨识度，而不是把所有句子改得一样。',
        'Voice analysis uses line length, ending patterns and sampled expressions from saved dialogue. The goal is recognisable characters, not identical sentences.'
      ),
      sections,
      createdAt: now
    }
  }

  if (fnId === 'growth') {
    const position = new Map(data.scenes.map((scene, index) => [scene.id, index] as const))
    const sections: AIRoleReportSection[] = characters.map((character) => {
      const stats = characterLineStats(lines, character)
      const sceneIds = [
        ...new Set(stats.lines.map((line) => line.chapterId).filter((id): id is ID => Boolean(id)))
      ].sort((a, b) => (position.get(a) ?? 0) - (position.get(b) ?? 0))
      const scenes = sceneIds
        .map((id) => data.chapters.find((chapter) => chapter.id === id))
        .filter((scene): scene is Chapter => Boolean(scene))
      const first = scenes[0]
      const last = scenes[scenes.length - 1]
      return {
        title: character.name,
        body: scenes.length
          ? tx(
              `${character.name}在 ${scenes.length} 个场景中有已保存台词。当前轨迹从「${first?.title}」延伸到「${last?.title}」。${character.profile ? `角色卡背景为：${truncate(character.profile, 70)}。` : ''}`,
              `${character.name} has saved lines in ${scenes.length} scenes, from ${q(first?.title ?? '')} to ${q(last?.title ?? '')}.${character.profile ? ` Card background: ${truncate(character.profile, 70)}.` : ''}`
            )
          : tx(
              '还没有足够的出场记录来判断成长轨迹。',
              'Not enough appearances to judge a growth arc yet.'
            ),
        bullets: scenes.length
          ? [
              tx(
                `首次出场：${first?.title ?? '暂无'}`,
                `First appearance: ${first?.title ?? 'none'}`
              ),
              tx(
                `最近出场：${last?.title ?? '暂无'}`,
                `Latest appearance: ${last?.title ?? 'none'}`
              ),
              tx(`出场场景数：${scenes.length}`, `Scenes: ${scenes.length}`),
              tx(
                '检查每一次出场是否都让角色的态度发生了可见变化。',
                'Check whether every appearance visibly shifts their attitude.'
              )
            ]
          : [
              tx(
                '先为主要角色安排连续出场。',
                'Give the main characters consecutive appearances first.'
              )
            ]
      }
    })
    return {
      title: tx(`角色成长轨迹 · ${names}`, `Character growth arc · ${names}`),
      summary: tx(
        '成长轨迹只使用真实场景顺序与已保存台词，不额外编造未发生的事件。建议把「开端状态 → 中段变化 → 结尾选择」写成三句话。',
        'The arc only uses real scene order and saved dialogue. Write it as three sentences: opening state, midpoint change, final choice.'
      ),
      sections,
      createdAt: now
    }
  }

  return {
    title: tx(`角色分析 · ${names}`, `Character analysis · ${names}`),
    summary: tx('选择具体的分析功能开始。', 'Choose a specific analysis function to begin.'),
    sections: [],
    createdAt: now
  }
}

export async function mockRoleReply(args: {
  character: Character
  scene: Chapter | null
  background: string
  userMessage: string
  turn: number
}): Promise<string> {
  await delay(520 + Math.floor(Math.random() * 360))
  const { character, scene, background, userMessage, turn } = args
  const style = character.speechStyle ? truncate(character.speechStyle, 40) : tx('平静', 'calm')
  const setting = scene ? scene.title : background.trim() || tx('此刻', 'this moment')
  const echo = truncate(userMessage, 36)
  const replies = [
    tx(
      `（${character.name}看了你一会儿，语气${style}）我没有立刻回答，是因为你说的「${echo}」正好碰到了我不想谈的部分。${scene ? `${scene.title}之前发生的事，还没有结束。` : '有些事，还没有结束。'}`,
      `(${character.name} watches you for a moment, ${style}) I did not answer at once because ${q(echo)} touches something I would rather avoid. ${scene ? `What happened before ${scene.title} is not over.` : 'Some things are not over.'}`
    ),
    tx(
      `（在${setting}，${character.name}把视线移开）如果我只是说「没事」，你会信吗？你可以继续问，但别替我决定答案。`,
      `(In ${setting}, ${character.name} looks away) If I said it was nothing, would you believe me? You can keep asking, but do not decide the answer for me.`
    ),
    tx(
      `（${character.name}停了一下，像是在挑一个不那么锋利的说法）我确实在意，只是不确定说出来之后，我们还能不能像现在这样站着说话。`,
      `(${character.name} pauses, choosing a less sharp way to say it) I do care. I am just not sure we could still stand here talking if I said it out loud.`
    )
  ]
  return replies[turn % replies.length]
}

/* Seed conversations */

function seedMessage(
  conversationId: ID,
  role: AIMessage['role'],
  content: string,
  minutesAgo: number
): AIMessage {
  return {
    id: crypto.randomUUID(),
    conversationId,
    role,
    content,
    createdAt: new Date(Date.now() - minutesAgo * 60_000).toISOString(),
    status: 'complete'
  }
}

export function seedConversations(args: { projectId: ID; data: AIProjectData }): {
  conversations: AIConversation[]
  messages: AIMessage[]
} {
  const { projectId, data } = args
  const character = data.characters[0]
  const scene = data.scenes[0]
  const chapter = data.chapters.find((item) => item.kind === 'chapter')
  const baseContext = [contextId('project', projectId)]
  if (character) baseContext.push(contextId('character', character.id))
  if (scene) baseContext.push(contextId('scene', scene.id))
  else if (chapter) baseContext.push(contextId('chapter', chapter.id))
  const conversations: AIConversation[] = []
  const messages: AIMessage[] = []
  const create = (
    title: string,
    type: AIConversation['type'],
    minutesAgo: number,
    contextIds: string[]
  ): AIConversation => {
    const createdAt = new Date(Date.now() - minutesAgo * 60_000).toISOString()
    const conversation: AIConversation = {
      id: crypto.randomUUID(),
      projectId,
      title,
      type,
      createdAt,
      updatedAt: createdAt,
      contextIds
    }
    conversations.push(conversation)
    return conversation
  }

  if (scene) {
    const conversation = create(
      tx('章节节奏梳理', 'Pacing review'),
      'analysis',
      60 * 26,
      baseContext
    )
    messages.push(
      seedMessage(
        conversation.id,
        'user',
        tx(
          `帮我看看「${scene.title}」这一场的节奏。`,
          `Can you look at the pacing of ${q(scene.title)}?`
        ),
        60 * 26
      ),
      seedMessage(
        conversation.id,
        'assistant',
        tx(
          `我把「${scene.title}」放在当前工程的结构里看了一遍。\n\n• 这场承担的是${scene.purpose ? `「${truncate(scene.purpose, 50)}」` : '推进主线的功能'}。\n• 场景摘要${scene.summary ? '已经具备，可以据此检查前后因果。' : '还没有填写，建议补一句「这场之后什么发生了变化」。'}\n• 如果开场直接进入动作，节奏会更紧；解释性对白可以后移。\n\n把相邻场景也关联进来，我可以继续检查这场与前后两场的衔接。`,
          `I placed ${q(scene.title)} in the project structure.\n\n• The scene serves ${scene.purpose ? q(truncate(scene.purpose, 50)) : 'the main line'}.\n• The summary ${scene.summary ? 'is present, so we can check cause and effect.' : 'is missing; add a sentence about what changed after it.'}\n• Starting with action would tighten the pace; move explanatory dialogue later.\n\nAttach the neighbouring scenes and I can check the transitions.`
        ),
        60 * 25
      )
    )
  }

  if (character) {
    const conversation = create(
      tx('角色语气自查', 'Character voice check'),
      'role',
      60 * 5,
      baseContext
    )
    messages.push(
      seedMessage(
        conversation.id,
        'user',
        tx(
          `检查一下${character.name}的说话方式是否符合角色卡。`,
          `Check whether ${character.name}'s voice matches the card.`
        ),
        60 * 5
      ),
      seedMessage(
        conversation.id,
        'assistant',
        tx(
          `角色卡中的说话风格是「${character.speechStyle || '未填写'}」。${character.profile ? `背景设定是：${truncate(character.profile, 80)}。` : ''}\n\n目前最值得强化的是句子长度和称呼习惯。建议让${character.name}在情绪升高时反而更短、更克制，这比直接加感叹号更有辨识度。`,
          `The card describes the voice as ${q(character.speechStyle || 'not set')}.${character.profile ? ` Background: ${truncate(character.profile, 80)}.` : ''}\n\nThe strongest next step is sentence length and forms of address. Under pressure, let ${character.name} become shorter and more controlled rather than adding exclamation marks.`
        ),
        60 * 5
      )
    )
  }

  if (scene) {
    const dialogue = data.activeLines.find(
      (line) => line.type === 'dialogue' && line.content.trim()
    )
    const conversation = create(
      tx('开场对白润色', 'Opening dialogue polish'),
      'writing',
      60 * 2,
      baseContext
    )
    messages.push(
      seedMessage(
        conversation.id,
        'user',
        tx('帮我把开场对白改得更自然一点。', 'Make the opening dialogue feel more natural.'),
        60 * 2
      ),
      seedMessage(
        conversation.id,
        'assistant',
        dialogue
          ? tx(
              `我先从当前场景里挑一句台词：\n\n${dialogue.characterId ? `${data.characters.find((c) => c.id === dialogue.characterId)?.name ?? '角色'}：` : ''}${dialogue.content}\n\n更自然的版本可以删掉书面语转折，把信息拆成两个停顿。比如：\n\n「${soften(dialogue.content)}」\n\n如果你把这段对白放进写作工具，我可以一次给出三个不同语气的候选。`,
              `I picked a line from the open scene:\n\n${dialogue.characterId ? `${data.characters.find((c) => c.id === dialogue.characterId)?.name ?? 'Character'}: ` : ''}${dialogue.content}\n\nA more natural version can remove written connectors and split the information across two beats:\n\n${q(soften(dialogue.content))}\n\nOpen the writing tools and I can give three versions with different tones.`
            )
          : tx(
              `当前场景还没有已保存的台词。打开写作工具，把需要润色的对白贴进去，我可以给出多个候选版本，并保留原文做对比。`,
              `The open scene has no saved dialogue yet. Open the writing tools, paste the dialogue, and I can return several candidates with the original preserved for comparison.`
            ),
        60 * 2
      )
    )
  }

  if (conversations.length === 0) {
    const conversation = create(tx('项目概览', 'Project overview'), 'chat', 30, baseContext)
    messages.push(
      seedMessage(
        conversation.id,
        'user',
        tx('介绍一下当前工程的写作资料。', 'Summarize this project.'),
        30
      ),
      seedMessage(
        conversation.id,
        'assistant',
        tx(
          `「${projectTitle(data)}」目前有 ${data.chapters.length} 个章节节点、${data.scenes.length} 个场景和 ${data.characters.length} 个角色。先在右侧添加上下文资料，我就能围绕它们继续工作。`,
          `${q(projectTitle(data))} has ${data.chapters.length} chapter nodes, ${data.scenes.length} scenes and ${data.characters.length} characters. Attach context on the right and I can work with it.`
        ),
        30
      )
    )
  }

  return { conversations, messages }
}

export function analysisSummary(results: readonly AIAnalysisResult[]): string {
  return results
    .slice(0, 3)
    .map((result) => `• ${result.title}`)
    .join('\n')
}
