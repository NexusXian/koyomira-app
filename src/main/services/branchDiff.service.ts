import { diffLines, diffStats, type BranchDiffSummary, type LineDiff } from '../../shared/diff'
import { getBranch, getBranchScene, listBranchSceneRows, parseBranchLines } from './branch.service'
import { listLines } from './line.service'
import { toDraft } from './snapshot.service'

/** Base → branch comparison for every scene in the branch. */
export function getBranchDiffSummary(branchId: string): BranchDiffSummary {
  getBranch(branchId)
  const scenes: BranchDiffSummary['scenes'] = []
  const totals = { added: 0, removed: 0, changed: 0 }
  for (const row of listBranchSceneRows(branchId)) {
    const stats = diffStats(
      diffLines(parseBranchLines(row.base_lines_json), parseBranchLines(row.lines_json))
    )
    const changed = stats.added + stats.removed + stats.changed > 0
    scenes.push({ chapterId: row.chapter_id, title: row.chapter_title, stats, changed })
    totals.added += stats.added
    totals.removed += stats.removed
    totals.changed += stats.changed
  }
  return {
    scenes,
    totals,
    changedSceneCount: scenes.filter((scene) => scene.changed).length
  }
}

export function getBranchSceneDiff(branchId: string, chapterId: string): LineDiff[] {
  const scene = getBranchScene(branchId, chapterId)
  return diffLines(scene.baseLines, scene.lines)
}

/** Current main → branch comparison, for deciding what a merge would change. */
export function getBranchDiffAgainstMain(branchId: string): BranchDiffSummary {
  getBranch(branchId)
  const scenes: BranchDiffSummary['scenes'] = []
  const totals = { added: 0, removed: 0, changed: 0 }
  for (const row of listBranchSceneRows(branchId)) {
    const stats = diffStats(
      diffLines(listLines(row.chapter_id).map(toDraft), parseBranchLines(row.lines_json))
    )
    const changed = stats.added + stats.removed + stats.changed > 0
    scenes.push({ chapterId: row.chapter_id, title: row.chapter_title, stats, changed })
    totals.added += stats.added
    totals.removed += stats.removed
    totals.changed += stats.changed
  }
  return {
    scenes,
    totals,
    changedSceneCount: scenes.filter((scene) => scene.changed).length
  }
}

export function getBranchSceneDiffAgainstMain(branchId: string, chapterId: string): LineDiff[] {
  const scene = getBranchScene(branchId, chapterId)
  return diffLines(listLines(chapterId).map(toDraft), scene.lines)
}
