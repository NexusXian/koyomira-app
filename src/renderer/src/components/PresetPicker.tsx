import { Check } from 'lucide-react'
import type { ReactNode } from 'react'

interface Preset<T extends string> {
  id: T
  label: string
  swatch: ReactNode
}

interface Props<T extends string> {
  /** Accessible name of the group. */
  label: string
  presets: readonly Preset<T>[]
  value: T
  onChange(id: T): void
}

/** Cards with a color swatch each, for the color palette and the editor paper. */
export function PresetPicker<T extends string>({
  label,
  presets,
  value,
  onChange
}: Props<T>): React.JSX.Element {
  return (
    <div className="preset-grid" role="radiogroup" aria-label={label}>
      {presets.map((preset) => {
        const selected = preset.id === value
        return (
          <button
            key={preset.id}
            type="button"
            role="radio"
            aria-checked={selected}
            className={`preset-option ${selected ? 'selected' : ''}`}
            onClick={() => onChange(preset.id)}
          >
            {preset.swatch}
            <span className="preset-name">{preset.label}</span>
            {selected && (
              <span className="preset-check">
                <Check />
              </span>
            )}
          </button>
        )
      })}
    </div>
  )
}
