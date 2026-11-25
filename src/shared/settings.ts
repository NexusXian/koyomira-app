export type ThemeSetting = 'system' | 'light' | 'dark'
export type Language = 'zh-CN' | 'en' | 'ja'

export interface AppSettings {
  theme: ThemeSetting
  language: Language
  /** Zoom factor for the whole window, one of UI_SCALES. */
  uiScale: number
  /** Font size in px for script lines and the outline editors. */
  editorFontSize: number
}

export const THEMES: readonly ThemeSetting[] = ['system', 'light', 'dark']
export const LANGUAGES: readonly Language[] = ['zh-CN', 'en', 'ja']

export const UI_SCALES: readonly number[] = [0.8, 0.9, 1, 1.1, 1.25, 1.5, 1.75, 2]
export const EDITOR_FONT_SIZE = { min: 12, max: 28, initial: 15 }

export const DEFAULT_SETTINGS: AppSettings = {
  theme: 'system',
  language: 'zh-CN',
  uiScale: 1,
  editorFontSize: EDITOR_FONT_SIZE.initial
}

/** The next larger (dir 1) or smaller (dir -1) entry in UI_SCALES. */
export function stepUiScale(current: number, dir: 1 | -1): number {
  const index = UI_SCALES.indexOf(current)
  const from = index < 0 ? UI_SCALES.indexOf(1) : index
  return UI_SCALES[Math.max(0, Math.min(UI_SCALES.length - 1, from + dir))]
}
