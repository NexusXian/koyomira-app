import { create } from 'zustand'
import { translate, type MessageKey } from '../../../shared/messages'
import { DEFAULT_SETTINGS, type AppSettings } from '../../../shared/settings'

interface SettingsState {
  settings: AppSettings
  load(): Promise<void>
  update(patch: Partial<AppSettings>): Promise<void>
}

export const useSettings = create<SettingsState>((set) => ({
  settings: DEFAULT_SETTINGS,
  load: async () => {
    const settings = await window.api.settings.get()
    set({ settings })
    document.documentElement.lang = settings.language
  },
  update: async (patch) => {
    const settings = await window.api.settings.update(patch)
    set({ settings })
    document.documentElement.lang = settings.language
  }
}))

export type TFunction = (key: MessageKey, vars?: Record<string, string | number>) => string

/** Returns a translator bound to the current interface language; re-renders when it changes. */
export function useT(): TFunction {
  const language = useSettings((s) => s.settings.language)
  return (key, vars) => translate(language, key, vars)
}

/** For non-component code such as store actions. */
export function t(key: MessageKey, vars?: Record<string, string | number>): string {
  return translate(useSettings.getState().settings.language, key, vars)
}
