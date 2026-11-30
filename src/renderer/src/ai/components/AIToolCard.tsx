import { ArrowRight } from 'lucide-react'
import { useT } from '../../stores/settings'
import type { AIToolMeta } from '../meta'

export function AIToolCard({
  tool,
  onSelect
}: {
  tool: AIToolMeta
  onSelect(): void
}): React.JSX.Element {
  const t = useT()
  const Icon = tool.icon
  return (
    <button type="button" className="ai-tool-card" onClick={onSelect}>
      <span className="ai-tool-icon">
        <Icon />
      </span>
      <span className="ai-tool-copy">
        <strong>{t(tool.nameKey)}</strong>
        <small>{t(tool.descKey)}</small>
      </span>
      <ArrowRight className="ai-tool-arrow" />
    </button>
  )
}
