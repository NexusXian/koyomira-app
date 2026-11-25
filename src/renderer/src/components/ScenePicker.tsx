import { useMemo } from 'react'
import { ArrowRight } from 'lucide-react'
import type { Chapter, ID } from '../../../shared/types'
import { useT } from '../stores/settings'
import { useWorkspace } from '../stores/workspace'
import { parentPath, scenesInOrder } from '../utils/branching'

interface Props {
  value: ID | null | undefined
  onChange(id: ID | null): void
  /** Label of the "no target" entry, e.g. "continue in this scene". */
  emptyLabel: string
  ariaLabel: string
}

/** Scene selector grouped by chapter, with a button that opens the chosen scene. */
export function ScenePicker({ value, onChange, emptyLabel, ariaLabel }: Props): React.JSX.Element {
  const t = useT()
  const chapters = useWorkspace((s) => s.chapters)
  const activeChapterId = useWorkspace((s) => s.activeChapterId)
  const openChapter = useWorkspace((s) => s.openChapter)

  const groups = useMemo(() => {
    const byId = new Map(chapters.map((c) => [c.id, c]))
    const map = new Map<string, Chapter[]>()
    for (const scene of scenesInOrder(chapters)) {
      const path = parentPath(scene, byId)
      map.set(path, [...(map.get(path) ?? []), scene])
    }
    return [...map]
  }, [chapters])

  const known = Boolean(value && chapters.some((c) => c.id === value && c.kind === 'scene'))
  const broken = Boolean(value) && !known

  return (
    <span className={`scene-picker ${broken ? 'broken' : ''} ${value ? '' : 'empty'}`}>
      <select
        value={value ?? ''}
        aria-label={ariaLabel}
        onChange={(e) => onChange(e.target.value || null)}
      >
        <option value="">{emptyLabel}</option>
        {broken && <option value={value!}>{t('scene.deleted')}</option>}
        {groups.map(([path, scenes]) => {
          const options = scenes.map((s) => (
            <option key={s.id} value={s.id}>
              {s.id === activeChapterId ? t('scene.current', { name: s.title }) : s.title}
            </option>
          ))
          return path ? (
            <optgroup key={path} label={path}>
              {options}
            </optgroup>
          ) : (
            options
          )
        })}
      </select>
      {known && value !== activeChapterId && (
        <button
          type="button"
          className="icon-btn"
          title={t('scene.goTo')}
          aria-label={t('scene.goTo')}
          onClick={() => void openChapter(value!)}
        >
          <ArrowRight />
        </button>
      )}
    </span>
  )
}
