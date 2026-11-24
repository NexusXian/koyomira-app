export type ThemeSetting = 'system' | 'light' | 'dark'
export type Language = 'zh-CN' | 'en' | 'ja'

export interface AppSettings {
  theme: ThemeSetting
  language: Language
}

export const THEMES: readonly ThemeSetting[] = ['system', 'light', 'dark']
export const LANGUAGES: readonly Language[] = ['zh-CN', 'en', 'ja']

export const DEFAULT_SETTINGS: AppSettings = { theme: 'system', language: 'zh-CN' }
