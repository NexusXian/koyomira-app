import type { ScriptLineDraft } from './types'

export type LineDiffKind = 'same' | 'added' | 'removed' | 'changed'

/** One row of a line-level comparison between two versions of a scene. */
export interface LineDiff {
  kind: LineDiffKind
  before?: ScriptLineDraft
  after?: ScriptLineDraft
}

export interface DiffStats {
  added: number
  removed: number
  changed: number
}

const contentKey = (line: ScriptLineDraft): string =>
  JSON.stringify([
    line.type,
    line.characterId,
    line.monologue,
    line.narration,
    line.emotionLabel,
    line.content,
    line.stageTag,
    line.options,
    line.jumpTargetChapterId,
    line.jumpNote,
    line.conditions,
    line.effects
  ])

/**
 * Line-level diff of two scene versions. Lines keep their id across edits, so the id is matched
 * first and a same-id pair with different content becomes `changed`; the rest are added/removed.
 */
export function diffLines(
  before: readonly ScriptLineDraft[],
  after: readonly ScriptLineDraft[]
): LineDiff[] {
  const n = before.length
  const m = after.length
  const dp: Uint32Array[] = Array.from({ length: n + 1 }, () => new Uint32Array(m + 1))
  for (let i = n - 1; i >= 0; i--) {
    for (let j = m - 1; j >= 0; j--) {
      dp[i][j] =
        before[i].id === after[j].id ? dp[i + 1][j + 1] + 1 : Math.max(dp[i + 1][j], dp[i][j + 1])
    }
  }

  const out: LineDiff[] = []
  let i = 0
  let j = 0
  while (i < n && j < m) {
    if (before[i].id === after[j].id) {
      out.push({
        kind: contentKey(before[i]) === contentKey(after[j]) ? 'same' : 'changed',
        before: before[i],
        after: after[j]
      })
      i++
      j++
    } else if (dp[i + 1][j] >= dp[i][j + 1]) {
      out.push({ kind: 'removed', before: before[i] })
      i++
    } else {
      out.push({ kind: 'added', after: after[j] })
      j++
    }
  }
  while (i < n) out.push({ kind: 'removed', before: before[i++] })
  while (j < m) out.push({ kind: 'added', after: after[j++] })
  return out
}

export function diffStats(rows: readonly LineDiff[]): DiffStats {
  const stats: DiffStats = { added: 0, removed: 0, changed: 0 }
  for (const row of rows) {
    if (row.kind === 'added') stats.added++
    else if (row.kind === 'removed') stats.removed++
    else if (row.kind === 'changed') stats.changed++
  }
  return stats
}
