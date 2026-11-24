import { MAIN_MIN_WIDTH, useLayout, type Side } from '../stores/layout'
import { useT } from '../stores/settings'

/** Drag to resize the adjacent sidebar; double-click restores the default width. */
export function ResizeHandle({ side }: { side: Side }): React.JSX.Element {
  const t = useT()
  const setWidth = useLayout((s) => s.setWidth)
  const resetWidth = useLayout((s) => s.resetWidth)

  // Measures the rendered panels, which may be narrower than the stored widths on small windows.
  const measure = (handle: HTMLElement): { width: number; max: number } => {
    const own = side === 'left' ? handle.previousElementSibling : handle.nextElementSibling
    const other = document.querySelector(side === 'left' ? '.right-panel' : '.sidebar')
    return {
      width: own?.getBoundingClientRect().width ?? useLayout.getState().widths[side],
      max: window.innerWidth - MAIN_MIN_WIDTH - (other?.getBoundingClientRect().width ?? 0)
    }
  }

  const onPointerDown = (e: React.PointerEvent<HTMLDivElement>): void => {
    e.preventDefault()
    const handle = e.currentTarget
    const startX = e.clientX
    const { width: startWidth, max } = measure(handle)
    handle.setPointerCapture(e.pointerId)
    document.body.classList.add('resizing')

    const onMove = (ev: PointerEvent): void => {
      const delta = ev.clientX - startX
      setWidth(side, side === 'left' ? startWidth + delta : startWidth - delta, max)
    }
    const onUp = (): void => {
      handle.removeEventListener('pointermove', onMove)
      handle.removeEventListener('pointerup', onUp)
      handle.removeEventListener('pointercancel', onUp)
      document.body.classList.remove('resizing')
    }
    handle.addEventListener('pointermove', onMove)
    handle.addEventListener('pointerup', onUp)
    handle.addEventListener('pointercancel', onUp)
  }

  const onKeyDown = (e: React.KeyboardEvent<HTMLDivElement>): void => {
    const step = e.shiftKey ? 40 : 10
    const { width, max } = measure(e.currentTarget)
    const grow = side === 'left' ? 'ArrowRight' : 'ArrowLeft'
    const shrink = side === 'left' ? 'ArrowLeft' : 'ArrowRight'
    if (e.key === grow) setWidth(side, width + step, max)
    else if (e.key === shrink) setWidth(side, width - step, max)
  }

  return (
    <div
      className={`resize-handle ${side}`}
      role="separator"
      aria-orientation="vertical"
      aria-label={t(side === 'left' ? 'resize.left' : 'resize.right')}
      tabIndex={0}
      title={t('resize.hint')}
      onPointerDown={onPointerDown}
      onDoubleClick={() => resetWidth(side)}
      onKeyDown={onKeyDown}
    />
  )
}
