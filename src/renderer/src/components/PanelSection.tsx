import { ChevronRight } from 'lucide-react'
import type { ReactNode } from 'react'
import { useLayout, type PanelKey } from '../stores/layout'
import { useT } from '../stores/settings'

interface Props {
  id: PanelKey
  title: string
  className?: string
  tour?: string
  actions?: ReactNode
  children: ReactNode
}

/** A right-panel section whose heading folds the body away, like the panels in Feishu. */
export function PanelSection({
  id,
  title,
  className,
  tour,
  actions,
  children
}: Props): React.JSX.Element {
  const t = useT()
  const open = useLayout((s) => s.expanded[id])
  const toggleSection = useLayout((s) => s.toggleSection)

  return (
    <section className={`panel-section ${className ?? ''}`} data-tour={tour}>
      <div className="side-heading">
        <button
          type="button"
          className="section-toggle"
          aria-expanded={open}
          title={t(open ? 'panel.collapse' : 'panel.expand')}
          onClick={() => toggleSection(id)}
        >
          <ChevronRight />
          <span>{title}</span>
        </button>
        {actions && <span className="section-actions">{actions}</span>}
      </div>
      <div className="section-body" hidden={!open}>
        {children}
      </div>
    </section>
  )
}
