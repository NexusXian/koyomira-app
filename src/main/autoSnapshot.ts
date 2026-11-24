import { createSnapshot } from './services/snapshot.service'

const INTERVAL_MS = 5 * 60 * 1000

const dirty = new Set<string>()
let timer: NodeJS.Timeout | null = null

export function markDirty(chapterId: string): void {
  dirty.add(chapterId)
}

export function runAutoSnapshots(): void {
  for (const chapterId of [...dirty]) {
    dirty.delete(chapterId)
    try {
      createSnapshot(chapterId, 'auto', true)
    } catch (err) {
      // The chapter may have been deleted since it was edited.
      console.error(`[auto-snapshot] ${chapterId}:`, err)
    }
  }
}

export function startAutoSnapshots(): void {
  timer ??= setInterval(runAutoSnapshots, INTERVAL_MS)
}

export function stopAutoSnapshots(): void {
  if (timer) clearInterval(timer)
  timer = null
}
