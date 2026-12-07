import { DEFAULT_AI_CONFIG, type AIConfig } from './ai'
import type { UpdateChannel } from './updater'

export type ThemeSetting = 'system' | 'light' | 'dark'
export type Language = 'zh-CN' | 'en' | 'ja' | 'ru'
export type EditorFont = 'system' | 'serif' | 'kai' | 'mono'
/** Colors of the whole interface; each one comes in a light and a dark set. */
export type ColorPalette =
  'default' | 'cream' | 'sage' | 'rose' | 'ocean' | 'lavender' | 'midnight' | 'ink'
/** Background and text colors of the editor area, whatever the palette and mode. */
export type EditorSurface = 'default' | 'paper-white' | 'paper-warm' | 'paper-gray' | 'paper-dark'
/** Spacing of lists, buttons and panels. */
export type Density = 'compact' | 'comfortable' | 'spacious'

export const COLOR_PALETTES: readonly ColorPalette[] = [
  'default',
  'cream',
  'sage',
  'rose',
  'ocean',
  'lavender',
  'midnight',
  'ink'
]
export const EDITOR_SURFACES: readonly EditorSurface[] = [
  'default',
  'paper-white',
  'paper-warm',
  'paper-gray',
  'paper-dark'
]
export const DENSITIES: readonly Density[] = ['compact', 'comfortable', 'spacious']

/** Accent colors offered next to the palette's own one and a custom color. */
export const ACCENT_PRESETS: readonly string[] = [
  '#3f7fe0',
  '#5b6ee1',
  '#8b6be0',
  '#d9578a',
  '#e0783f',
  '#c9962e',
  '#3a9a6a',
  '#2f9e9a'
]

const HEX_COLOR = /^#[0-9a-f]{6}$/

/** A `#rrggbb` color in lowercase; null when cleared; undefined when invalid. */
export function hexColor(value: unknown): string | null | undefined {
  if (value === null) return null
  return typeof value === 'string' && HEX_COLOR.test(value) ? value.toLowerCase() : undefined
}

/** White or near-black, whichever reads better on top of `hex`. */
export function inkOn(hex: string): string {
  const n = parseInt(hex.slice(1), 16)
  const channel = (c: number): number => {
    const s = c / 255
    return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4
  }
  const luminance =
    0.2126 * channel(n >> 16) + 0.7152 * channel((n >> 8) & 255) + 0.0722 * channel(n & 255)
  return luminance > 0.4 ? '#1c1c1e' : '#ffffff'
}

/** Font stacks rather than names: the first family installed on the system wins. */
export const EDITOR_FONT_STACKS: Record<EditorFont, string> = {
  system:
    '-apple-system, BlinkMacSystemFont, "PingFang SC", "Hiragino Sans GB", "Microsoft YaHei", "Segoe UI", sans-serif',
  serif: '"Songti SC", "Noto Serif CJK SC", "Source Han Serif SC", SimSun, serif',
  kai: '"Kaiti SC", "STKaiti", KaiTi, "Noto Serif CJK SC", serif',
  mono: 'ui-monospace, "SF Mono", Menlo, Consolas, monospace'
}
export const EDITOR_FONTS: readonly EditorFont[] = ['system', 'serif', 'kai', 'mono']

/** A preset id or an installed font family name, resolved to a CSS stack. */
export function editorFontStack(value: string): string {
  if (value in EDITOR_FONT_STACKS) return EDITOR_FONT_STACKS[value as EditorFont]
  const family = value.replace(/\\/g, '\\\\').replace(/"/g, '\\"')
  return `"${family}", ${EDITOR_FONT_STACKS.system}`
}

export type ShortcutCommand =
  | 'save'
  | 'find'
  | 'undo'
  | 'redo'
  | 'insertDialogue'
  | 'insertStage'
  | 'moveLineUp'
  | 'moveLineDown'

export const SHORTCUT_COMMANDS: readonly ShortcutCommand[] = [
  'save',
  'find',
  'undo',
  'redo',
  'insertDialogue',
  'insertStage',
  'moveLineUp',
  'moveLineDown'
]

/** Electron accelerators, e.g. "CmdOrCtrl+Shift+Z"; saved in settings.json. */
export const DEFAULT_SHORTCUTS: Record<ShortcutCommand, string> = {
  save: 'CmdOrCtrl+S',
  find: 'CmdOrCtrl+F',
  undo: 'CmdOrCtrl+Z',
  redo: 'CmdOrCtrl+Shift+Z',
  insertDialogue: 'CmdOrCtrl+Enter',
  insertStage: 'CmdOrCtrl+Shift+Enter',
  moveLineUp: 'Alt+Up',
  moveLineDown: 'Alt+Down'
}

export interface OnboardingSettings {
  welcomeVersion: number
  completedTourVersion: number
  dismissedTourVersion: number
  /** Feature tours already shown; each is offered automatically only once. */
  seenTours: string[]
}

/** Bump when the welcome screen or the tour changes enough to show them again. */
export const CURRENT_TOUR_VERSION = 3

export const DEFAULT_ONBOARDING: OnboardingSettings = {
  welcomeVersion: 0,
  completedTourVersion: 0,
  dismissedTourVersion: 0,
  seenTours: []
}

export interface BackupSettings {
  enabled: boolean
  intervalMinutes: number
  retentionCount: number
}

export const BACKUP_INTERVALS: readonly number[] = [5, 15, 30, 60]
export const BACKUP_RETENTION = { min: 5, max: 100 }

export const DEFAULT_BACKUP: BackupSettings = {
  enabled: true,
  intervalMinutes: 15,
  retentionCount: 10
}

export interface AppSettings {
  theme: ThemeSetting
  colorPalette: ColorPalette
  /** `#rrggbb` replacing the palette's accent; null keeps the palette's. */
  accentColor: string | null
  editorSurface: EditorSurface
  density: Density
  language: Language
  /** Zoom factor for the whole window, one of UI_SCALES. */
  uiScale: number
  /** Font size in px for script lines and the outline editors. */
  editorFontSize: number
  /** Typeface for script lines and the outline: a preset id or an installed family name. */
  editorFont: string
  /** Line height multiplier for script lines. */
  editorLineHeight: number
  /** Editor column width in px while focus mode is on. */
  focusWidth: number
  shortcuts: Record<ShortcutCommand, string>
  onboarding: OnboardingSettings
  autoBackup: BackupSettings
  ai: AIConfig
  updateChannel: UpdateChannel
}

/** Settings to change. `onboarding` may list single fields; the others keep their saved value. */
export type SettingsPatch = Partial<Omit<AppSettings, 'onboarding'>> & {
  onboarding?: Partial<OnboardingSettings>
}

export const THEMES: readonly ThemeSetting[] = ['system', 'light', 'dark']
export const LANGUAGES: readonly Language[] = ['zh-CN', 'en', 'ja', 'ru']

export const UI_SCALES: readonly number[] = [0.8, 0.9, 1, 1.1, 1.25, 1.5, 1.75, 2]
export const EDITOR_FONT_SIZE = { min: 12, max: 28, initial: 15 }
export const EDITOR_LINE_HEIGHT = { min: 1.2, max: 2.4, step: 0.1, initial: 1.7 }
export const FOCUS_WIDTH = { min: 480, max: 1200, step: 20, initial: 760 }

export const DEFAULT_SETTINGS: AppSettings = {
  theme: 'system',
  colorPalette: 'default',
  accentColor: null,
  editorSurface: 'default',
  density: 'comfortable',
  language: 'zh-CN',
  uiScale: 1,
  editorFontSize: EDITOR_FONT_SIZE.initial,
  editorFont: 'system',
  editorLineHeight: EDITOR_LINE_HEIGHT.initial,
  focusWidth: FOCUS_WIDTH.initial,
  shortcuts: { ...DEFAULT_SHORTCUTS },
  onboarding: { ...DEFAULT_ONBOARDING },
  autoBackup: { ...DEFAULT_BACKUP },
  ai: { ...DEFAULT_AI_CONFIG },
  updateChannel: 'stable'
}

const MODIFIERS = ['CmdOrCtrl', 'Ctrl', 'Meta', 'Alt', 'Shift']
const KEY_PATTERN =
  /^(?:[0-9A-Z]|F\d{1,2}|Plus|Minus|Equal|Comma|Period|Slash|Backslash|Semicolon|Quote|LeftBracket|RightBracket|Backquote|Tilde|Up|Down|Left|Right|Enter|Return|Escape|Esc|Space|Tab|Backspace|Delete|Home|End|PageUp|PageDown)$/

/** A modifier combination plus one key; bare keys are only allowed for the F keys. */
export function isAccelerator(value: unknown): value is string {
  if (typeof value !== 'string') return false
  const parts = value.split('+')
  if (parts.some((p) => !p)) return false
  const key = parts.pop()!
  const mods = parts
  return (
    KEY_PATTERN.test(key) &&
    mods.every((m) => MODIFIERS.includes(m)) &&
    (mods.length > 0 || /^F\d{1,2}$/.test(key))
  )
}

/** The next larger (dir 1) or smaller (dir -1) entry in UI_SCALES. */
export function stepUiScale(current: number, dir: 1 | -1): number {
  const index = UI_SCALES.indexOf(current)
  const from = index < 0 ? UI_SCALES.indexOf(1) : index
  return UI_SCALES[Math.max(0, Math.min(UI_SCALES.length - 1, from + dir))]
}
