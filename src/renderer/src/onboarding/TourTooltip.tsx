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
  return (
    <div className="tour-body" role="dialog" aria-labelledby="tour-title">
      <span className="tour-progress">{t('tour.progress', { n: position, total })}</span>
      <h3 id="tour-title">{t(step.titleKey)}</h3>
      <p>{t(step.descriptionKey)}</p>
      <div className="tour-actions">
        <button type="button" className="tour-skip" onClick={onSkip}>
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
