import { create } from 'zustand'

export interface PromptRequest {
  message: string
  initial: string
  resolve: (value: string | null) => void
}

export const usePromptStore = create<{ request: PromptRequest | null }>(() => ({ request: null }))

/** In-app replacement for window.prompt, which Electron does not support. */
export function askText(message: string, initial = ''): Promise<string | null> {
  return new Promise((resolve) => {
    usePromptStore.getState().request?.resolve(null)
    usePromptStore.setState({ request: { message, initial, resolve } })
  })
}
