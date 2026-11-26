import { randomUUID } from 'crypto'
import { getDb } from '../db/client'
import type {
  CharacterStat,
  DailyStat,
  Project,
  SceneStat,
  StatsOverview,
  WritingGoals
} from '../../shared/types'
import { countWords } from '../../shared/wordCount'
import { listChapters } from './chapter.service'
import { listCharacters } from './character.service'
import { getProject, updateProject } from './project.service'
import { toLine, type LineRow } from './rows'
import { listVariables } from './variable.service'

const MAX_DAYS = 365

function localDate(d: Date): string {
  const pad = (n: number): string => String(n).padStart(2, '0')
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`
}

/** Adds `delta`, negative when text was cut, to today's tally, which never drops below zero. */
export function recordDailyWords(projectId: string, delta: number): void {
  if (delta === 0) return
  const now = Date.now()
  getDb()
    .prepare(
      `INSERT INTO writing_daily_stats (id, project_id, date, words, created_at, updated_at)
       VALUES (?, ?, ?, MAX(0, ?), ?, ?)
       ON CONFLICT(project_id, date) DO UPDATE SET
         words = MAX(0, words + ?), updated_at = excluded.updated_at, version = version + 1`
    )
    .run(randomUUID(), projectId, localDate(new Date()), delta, now, now, delta)
}

/** Word counts computed from the saved script. */
export function getStatsOverview(projectId: string): StatsOverview {
  const db = getDb()
  const project = getProject(projectId)
  const chapters = listChapters(projectId)
  const characters = listCharacters(projectId)

  const rows = db
    .prepare(
      `SELECT l.* FROM script_lines l JOIN chapters c ON c.id = l.chapter_id
       WHERE c.project_id = ? ORDER BY l.chapter_id, l.order_index`
    )
    .all(projectId) as LineRow[]

  const wordsByScene = new Map<string, number>()
  const spoken = new Map<string, CharacterStat & { sceneIds: Set<string> }>()
  let options = 0
  let dialogueWords = 0
  for (const row of rows) {
    const line = toLine(row)
    const words = countWords([line])
    wordsByScene.set(line.chapterId, (wordsByScene.get(line.chapterId) ?? 0) + words)
    options += line.options?.length ?? 0
    if (line.type !== 'dialogue' || !line.characterId) continue
    dialogueWords += words
    const stat = spoken.get(line.characterId) ?? {
      characterId: line.characterId,
      words: 0,
      lines: 0,
      scenes: 0,
      share: 0,
      sceneIds: new Set()
    }
    stat.words += words
    stat.lines++
    stat.sceneIds.add(line.chapterId)
    spoken.set(line.characterId, stat)
  }

  const scenes = chapters.filter((c) => c.kind === 'scene')
  const titles = new Map(chapters.map((c) => [c.id, c.title]))
  const today = db
    .prepare('SELECT words FROM writing_daily_stats WHERE project_id = ? AND date = ?')
    .get(projectId, localDate(new Date())) as { words: number } | undefined

  return {
    project: {
      words: chapters.reduce((n, c) => n + c.wordCount, 0),
      chapters: chapters.filter((c) => c.kind === 'chapter').length,
      scenes: scenes.length,
      lines: rows.length,
      characters: characters.length,
      variables: listVariables(projectId).length,
      options,
      endings: scenes.filter((c) => c.endingType).length
    },
    characters: [...spoken.values()]
      .map(({ sceneIds, ...stat }) => ({
        ...stat,
        scenes: sceneIds.size,
        share: dialogueWords ? stat.words / dialogueWords : 0
      }))
      .sort((a, b) => b.words - a.words || a.characterId.localeCompare(b.characterId)),
    scenes: scenes.map((s): SceneStat => ({
      sceneId: s.id,
      title: s.title,
      chapterTitle: (s.parentId && titles.get(s.parentId)) || '',
      words: wordsByScene.get(s.id) ?? 0,
      targetWords: s.targetWords,
      status: s.status
    })),
    today: today?.words ?? 0,
    targetWords: project.targetWords,
    dailyGoal: project.dailyGoal
  }
}

/** The last `days` days ending today, oldest first; days without writing are included as zero. */
export function getDailyStats(projectId: string, days: number): DailyStat[] {
  const count = Math.max(1, Math.min(MAX_DAYS, Math.floor(days) || 1))
  const end = new Date()
  const start = new Date(end)
  start.setDate(start.getDate() - (count - 1))
  const rows = getDb()
    .prepare(
      'SELECT date, words FROM writing_daily_stats WHERE project_id = ? AND date >= ? AND date <= ?'
    )
    .all(projectId, localDate(start), localDate(end)) as DailyStat[]
  const byDate = new Map(rows.map((r) => [r.date, r.words]))
  const out: DailyStat[] = []
  for (let i = 0; i < count; i++) {
    const date = new Date(start)
    date.setDate(date.getDate() + i)
    const key = localDate(date)
    out.push({ date: key, words: byDate.get(key) ?? 0 })
  }
  return out
}

export function setGoals(projectId: string, goals: WritingGoals): Project {
  return updateProject(projectId, goals)
}
