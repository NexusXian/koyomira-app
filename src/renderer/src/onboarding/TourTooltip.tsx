import { X } from 'lucide-react'
import { useT } from '../stores/settings'
import type { TourStep } from './tourSteps'

interface TourTooltipProps {
  step: TourStep
  position: number
  total: number
  hasPrev: boolean
  isLast: boolean
  onPrevious(): void
  onNext(): void
  onSkip(): void
}

/** The card beside the highlighted element: what it is for and how to move on. */
export function TourTooltip({
  step,
  position,
  total,
  hasPrev,
  isLast,
  onPrevious,
  onNext,
  onSkip
}: TourTooltipProps): React.JSX.Element {
  const t = useT()
  const Icon = step.icon
  const percent = total > 0 ? (position / total) * 100 : 0
  return (
    <div className="tour-body" role="dialog" aria-labelledby="tour-title">
      <div className="tour-top">
        <span className="tour-icon">
          <Icon />
        </span>
        <span className="tour-progress">{t('tour.progress', { n: position, total })}</span>
        <button
          type="button"
          className="tour-close"
          title={t('tour.skip')}
          aria-label={t('tour.skip')}
          onClick={onSkip}
        >
          <X />
        </button>
      </div>
      <h3 id="tour-title">{t(step.titleKey)}</h3>
      <p>{t(step.descriptionKey)}</p>
      <div className="tour-bar" aria-hidden="true">
        <span style={{ width: `${percent}%` }} />
      </div>
      <div className="tour-actions">
        <button type="button" className="ghost tour-skip" onClick={onSkip}>
          {t('tour.skip')}
        </button>
        {hasPrev && (
          <button type="button" className="ghost" onClick={onPrevious}>
            {t('tour.back')}
          </button>
        )}
        <button type="button" className="primary tour-next" onClick={onNext}>
          {t(isLast ? 'tour.finish' : 'tour.next')}
        </button>
      </div>
    </div>
  )
}
