import { useState } from 'react'

interface Props extends Omit<React.InputHTMLAttributes<HTMLInputElement>, 'value' | 'onChange'> {
  value: number
  onChange(value: number): void
}

/** Number input that lets the user type intermediate text such as "-" or "1." without losing it. */
export function NumberField({ value, onChange, ...rest }: Props): React.JSX.Element {
  const [draft, setDraft] = useState(String(value))
  const [lastValue, setLastValue] = useState(value)
  if (value !== lastValue) {
    setLastValue(value)
    setDraft(String(value))
  }
  return (
    <input
      {...rest}
      type="text"
      inputMode="decimal"
      value={draft}
      onChange={(e) => {
        setDraft(e.target.value)
        const parsed = Number(e.target.value)
        if (e.target.value.trim() !== '' && Number.isFinite(parsed)) onChange(parsed)
      }}
      onBlur={(e) => {
        setDraft(String(value))
        rest.onBlur?.(e)
      }}
    />
  )
}
