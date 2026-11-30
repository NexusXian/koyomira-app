import { create } from 'zustand'
import { translate, type MessageKey } from '../../../shared/messages'
import {
  DEFAULT_SETTINGS,
  editorFontStack,
  inkOn,
  type AppSettings,
  type SettingsPatch
} from '../../../shared/settings'

interface SettingsState {
  settings: AppSettings
  load(): Promise<void>
  update(patch: SettingsPatch): Promise<void>
}

function applyToDocument(settings: AppSettings): void {
  const root = document.documentElement
  root.lang = settings.language
  root.dataset.palette = settings.colorPalette
  root.dataset.density = settings.density
  // A custom accent wins over the palette's; the tints derived from --accent follow.
  if (settings.accentColor) {
    root.style.setProperty('--accent', settings.accentColor)
    root.style.setProperty('--on-accent', inkOn(settings.accentColor))
  } else {
    root.style.removeProperty('--accent')
    root.style.removeProperty('--on-accent')
  }
  root.style.setProperty('--editor-font-size', `${settings.editorFontSize}px`)
  root.style.setProperty('--editor-font-family', editorFontStack(settings.editorFont))
  root.style.setProperty('--editor-line-height', String(settings.editorLineHeight))
  root.style.setProperty('--focus-width', `${settings.focusWidth}px`)
  root.style.setProperty('--ui-scale', String(settings.uiScale))
}

export const useSettings = create<SettingsState>((set) => ({
  settings: DEFAULT_SETTINGS,
  load: async () => {
    const settings = await window.api.settings.get()
    set({ settings })
    applyToDocument(settings)
  },
  update: async (patch) => {
    const settings = await window.api.settings.update(patch)
    set({ settings })
    applyToDocument(settings)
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
