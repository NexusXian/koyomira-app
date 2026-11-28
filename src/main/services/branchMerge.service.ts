import { getDb } from '../db/client'
import type { BranchMergeResult, ID, ScriptLineDraft } from '../../shared/types'
import {
  diffLines,
  diffStats,
  sameLines,
  type BranchMergeDetail,
  type BranchMergePreview,
  type BranchMergePreviewScene,
  type MergeSceneState
} from '../../shared/diff'
import { getChapter } from './chapter.service'
import { listLines, saveLines } from './line.service'
import { createSnapshot, toDraft } from './snapshot.service'
import { getBranch, getBranchScene, listBranchSceneRows, parseBranchLines } from './branch.service'

type MergeDecision = 'main' | 'branch'

function stateOf(
  base: ScriptLineDraft[],
  main: ScriptLineDraft[],
  branch: ScriptLineDraft[]
): { state: MergeSceneState; mainChanged: boolean; branchChanged: boolean } {
  const mainChanged = !sameLines(base, main)
  const branchChanged = !sameLines(base, branch)
  const state: MergeSceneState = !mainChanged
    ? branchChanged
      ? 'merge'
      : 'unchanged'
    : !branchChanged
      ? 'keep-main'
      : sameLines(main, branch)
        ? 'merge'
        : 'conflict'
  return { state, mainChanged, branchChanged }
}

function parseDrafts(json: string): ScriptLineDraft[] {
  return parseBranchLines(json)
}

/** Classifies every scene copy of the branch against current main and its base. */
export function previewMerge(branchId: string): BranchMergePreview {
  getBranch(branchId)
  const scenes: BranchMergePreviewScene[] = []
  let mergeableCount = 0
  let conflictCount = 0
  for (const row of listBranchSceneRows(branchId)) {
    const base = parseDrafts(row.base_lines_json)
    const branch = parseDrafts(row.lines_json)
    const main = listLines(row.chapter_id).map(toDraft)
    const { state, mainChanged, branchChanged } = stateOf(base, main, branch)
    if (state === 'merge') mergeableCount++
    if (state === 'conflict') conflictCount++
    scenes.push({
      chapterId: row.chapter_id,
      title: row.chapter_title,
      state,
      stats: diffStats(diffLines(base, branch)),
      mainChanged,
      branchChanged
    })
  }
  return {
    scenes,
    mergeableCount,
    conflictCount,
    changedCount: scenes.filter((scene) => scene.branchChanged).length
  }
}

export function getMergeDetail(branchId: string, chapterId: string): BranchMergeDetail {
  const scene = getBranchScene(branchId, chapterId)
  return {
    base: scene.baseLines,
    main: listLines(chapterId).map(toDraft),
    branch: scene.lines
  }
}

/**
 * Merges selected scenes. Conflicts must name their winner. A snapshot of each changed main
 * scene is written first, all inside one transaction. The branch keeps its own content; only
 * its baseline moves to the merged result, so it can be edited and merged again.
 */
export function mergeScenes(
  branchId: string,
  chapterIds: ID[],
  resolutions: Partial<Record<ID, MergeDecision>>
): BranchMergeResult {
  const branch = getBranch(branchId)
  if (branch.status !== 'active') throw new Error('Archived branches cannot be merged')
  const ids = [...new Set(chapterIds)]
  for (const chapterId of ids) {
    const chapter = getChapter(chapterId)
    if (chapter.projectId !== branch.projectId || chapter.kind !== 'scene') {
      throw new Error(`Chapter ${chapterId} is not a scene of this project`)
    }
  }

  const db = getDb()
  const result: BranchMergeResult = {
    mergedSceneIds: [],
    conflictedSceneIds: [],
    skippedSceneIds: [],
    snapshotIds: []
  }

  db.transaction(() => {
    const now = Date.now()
    let touched = false
    const selectRow = db.prepare(
      'SELECT * FROM script_branch_scenes WHERE branch_id = ? AND chapter_id = ?'
    )
    const updateBase = db.prepare(
      `UPDATE script_branch_scenes
       SET base_lines_json = ?, base_updated_at = ?, updated_at = ?, version = version + 1
       WHERE branch_id = ? AND chapter_id = ?`
    )

    for (const chapterId of ids) {
      const row = selectRow.get(branchId, chapterId) as
        { base_lines_json: string; lines_json: string } | undefined
      // No copy means the branch never touched this scene, which can happen for scenes added later.
      if (!row) {
        result.skippedSceneIds.push(chapterId)
        continue
      }

      const base = parseDrafts(row.base_lines_json)
      const branchLines = parseDrafts(row.lines_json)
      const main = listLines(chapterId).map(toDraft)
      const { state } = stateOf(base, main, branchLines)

      if (state === 'unchanged' || state === 'keep-main') {
        result.skippedSceneIds.push(chapterId)
        continue
      }

      let finalLines = main
      if (state === 'conflict') {
        result.conflictedSceneIds.push(chapterId)
        const decision = resolutions[chapterId]
        if (decision !== 'main' && decision !== 'branch') {
          const chapter = getChapter(chapterId)
          throw new Error(`Unresolved conflict in scene: ${chapter.title}`)
        }
        if (decision === 'branch') {
          const snapshot = createSnapshot(chapterId, 'manual')
          if (snapshot) result.snapshotIds.push(snapshot.id)
          saveLines(chapterId, branchLines)
          finalLines = listLines(chapterId).map(toDraft)
          result.mergedSceneIds.push(chapterId)
        }
      } else {
        // Both sides changed identically needs only the baseline to move.
        if (!sameLines(main, branchLines)) {
          const snapshot = createSnapshot(chapterId, 'manual')
          if (snapshot) result.snapshotIds.push(snapshot.id)
          saveLines(chapterId, branchLines)
          finalLines = listLines(chapterId).map(toDraft)
        }
        result.mergedSceneIds.push(chapterId)
      }

      updateBase.run(JSON.stringify(finalLines), now, now, branchId, chapterId)
      touched = true
    }

    if (touched) {
      db.prepare(
        'UPDATE script_branches SET updated_at = ?, version = version + 1 WHERE id = ?'
      ).run(now, branchId)
    }
  })()

  return result
}
