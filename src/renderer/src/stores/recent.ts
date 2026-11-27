import type { ID } from '../../../shared/types'

const PREFIX = 'koyomira.recent.'
const LIMIT = 12

/** Scenes opened recently in this project, newest first. */
export function recentScenes(projectId: ID | null): ID[] {
  if (!projectId) return []
  try {
    const saved = JSON.parse(localStorage.getItem(PREFIX + projectId) ?? '[]') as unknown
    return Array.isArray(saved) ? saved.filter((x): x is ID => typeof x === 'string') : []
  } catch {
    return []
  }
}

export function touchRecentScene(projectId: ID | null, chapterId: ID): void {
  if (!projectId) return
  const next = [chapterId, ...recentScenes(projectId).filter((id) => id !== chapterId)].slice(
    0,
    LIMIT
  )
  localStorage.setItem(PREFIX + projectId, JSON.stringify(next))
}
