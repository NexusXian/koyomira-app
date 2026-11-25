import { useState } from 'react'
import { Flag, Route } from 'lucide-react'
import type { Chapter, EndingType } from '../../../shared/types'
import { useT } from '../stores/settings'
import { useWorkspace } from '../stores/workspace'
import { ENDING_COLORS, ENDING_TYPES } from '../utils/branching'

/** Route-start and ending markers of a scene, shown as chips with an inline editor. */
export function SceneMarkers({ chapter }: { chapter: Chapter }): React.JSX.Element {
  const t = useT()
  const updateSceneMarkers = useWorkspace((s) => s.updateSceneMarkers)
  const [open, setOpen] = useState(false)
  const [routeName, setRouteName] = useState(chapter.routeName ?? '')
  const [endingName, setEndingName] = useState(chapter.endingName ?? '')

  const saveText = (field: 'routeName' | 'endingName', value: string): void => {
    const trimmed = value.trim()
    if (trimmed !== (chapter[field] ?? ''))
      void updateSceneMarkers(chapter.id, { [field]: trimmed || null })
  }
  const endingLabel = chapter.endingType
    ? chapter.endingName || t(`ending.${chapter.endingType}`)
    : null

  return (
    <>
      <span className="scene-markers">
        {chapter.routeName && (
          <span className="marker-chip route">
            <Route />
            {chapter.routeName}
          </span>
        )}
        {chapter.endingType && (
          <span
            className="marker-chip ending"
            style={{ '--ending': ENDING_COLORS[chapter.endingType] } as React.CSSProperties}
          >
            <Flag />
            {endingLabel}
          </span>
        )}
        <button
          className={`ghost marker-toggle ${open ? 'active' : ''}`}
          onClick={() => setOpen((o) => !o)}
          aria-expanded={open}
        >
          <Flag />
          {t('marker.edit')}
        </button>
      </span>
      {open && (
        <div className="marker-panel">
          <label className="marker-field">
            <span>
              <Route />
              {t('marker.route')}
            </span>
            <input
              value={routeName}
              maxLength={100}
              placeholder={t('marker.routePlaceholder')}
              onChange={(e) => setRouteName(e.target.value)}
              onBlur={() => saveText('routeName', routeName)}
              onKeyDown={(e) => e.key === 'Enter' && e.currentTarget.blur()}
            />
          </label>
          <div className="marker-field">
            <span>
              <Flag />
              {t('marker.ending')}
            </span>
            <div className="segmented" role="radiogroup" aria-label={t('marker.ending')}>
              {([null, ...ENDING_TYPES] as Array<EndingType | null>).map((type) => (
                <button
                  key={type ?? 'none'}
                  role="radio"
                  aria-checked={chapter.endingType === type || (!chapter.endingType && !type)}
                  className={
                    chapter.endingType === type || (!chapter.endingType && !type) ? 'selected' : ''
                  }
                  style={
                    type ? ({ '--ending': ENDING_COLORS[type] } as React.CSSProperties) : undefined
                  }
                  onClick={() => void updateSceneMarkers(chapter.id, { endingType: type })}
                >
                  {type && <span className="ending-dot" />}
                  {t(type ? `ending.${type}` : 'ending.none')}
                </button>
              ))}
            </div>
          </div>
          {chapter.endingType && (
            <label className="marker-field">
              <span>{t('marker.endingName')}</span>
              <input
                value={endingName}
                maxLength={100}
                placeholder={t(`ending.${chapter.endingType}`)}
                onChange={(e) => setEndingName(e.target.value)}
                onBlur={() => saveText('endingName', endingName)}
                onKeyDown={(e) => e.key === 'Enter' && e.currentTarget.blur()}
              />
            </label>
          )}
          <p className="marker-hint">{t('marker.hint')}</p>
        </div>
      )}
    </>
  )
}
