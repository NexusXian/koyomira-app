import { useEffect, useRef, useState } from 'react'
import { usePromptStore, type PromptRequest } from '../stores/prompt'
import { useT } from '../stores/settings'

export function PromptDialog(): React.JSX.Element | null {
  const request = usePromptStore((s) => s.request)
  if (!request) return null
  return <PromptForm key={request.message + request.initial} request={request} />
}

function PromptForm({ request }: { request: PromptRequest }): React.JSX.Element {
  const t = useT()
  const [value, setValue] = useState(request.initial)
  const inputRef = useRef<HTMLInputElement>(null)

  useEffect(() => {
    inputRef.current?.select()
  }, [])

  const close = (result: string | null): void => {
    usePromptStore.setState({ request: null })
    request.resolve(result)
  }

  return (
    <div className="modal-backdrop" onMouseDown={() => close(null)}>
      <form
        className="modal"
        onMouseDown={(e) => e.stopPropagation()}
        onSubmit={(e) => {
          e.preventDefault()
          close(value.trim() || null)
        }}
      >
        <label>{request.message}</label>
        <input
          ref={inputRef}
          value={value}
          maxLength={200}
          autoFocus
          onChange={(e) => setValue(e.target.value)}
          onKeyDown={(e) => e.key === 'Escape' && close(null)}
        />
        <div className="row-actions modal-actions">
          <button type="button" onClick={() => close(null)}>
            {t('common.cancel')}
          </button>
          <button type="submit" className="primary">
            {t('common.ok')}
          </button>
        </div>
      </form>
    </div>
  )
}
