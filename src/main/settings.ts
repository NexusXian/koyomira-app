import { app, BrowserWindow, nativeTheme } from 'electron'
import { readFileSync, renameSync, writeFileSync } from 'fs'
import { join } from 'path'
import {
  BACKUP_INTERVALS,
  BACKUP_RETENTIONS,
  DEFAULT_SETTINGS,
  EDITOR_FONT_SIZE,
  EDITOR_LINE_HEIGHT,
  FOCUS_WIDTH,
  isAccelerator,
  LANGUAGES,
  SHORTCUT_COMMANDS,
  THEMES,
  UI_SCALES,
  type AppSettings,
  type Language,
  type ThemeSetting
} from '../shared/settings'

let current: AppSettings = { ...DEFAULT_SETTINGS }

const file = (): string => join(app.getPath('userData'), 'settings.json')

export function loadSettings(): AppSettings {
  try {
    current = sanitize(JSON.parse(readFileSync(file(), 'utf8')), DEFAULT_SETTINGS)
  } catch {
    current = { ...DEFAULT_SETTINGS }
  }
  apply()
  return current
}

export function getSettings(): AppSettings {
  return current
}

export function updateSettings(patch: unknown): AppSettings {
  current = sanitize(patch, current)
  const tmp = `${file()}.tmp`
  writeFileSync(tmp, JSON.stringify(current, null, 2))
  renameSync(tmp, file())
  apply()
  return current
}

// nativeTheme drives both macOS vibrancy and the renderer's prefers-color-scheme.
function apply(): void {
  nativeTheme.themeSource = current.theme
  for (const win of BrowserWindow.getAllWindows()) win.webContents.setZoomFactor(current.uiScale)
}

/** Takes valid fields from `value`; anything missing or invalid keeps its value from `base`. */
function sanitize(value: unknown, base: AppSettings): AppSettings {
  const o = (typeof value === 'object' && value ? value : {}) as Record<string, unknown>
  const raw = (typeof o.shortcuts === 'object' && o.shortcuts ? o.shortcuts : {}) as Record<
    string,
    unknown
  >
  const shortcuts = { ...base.shortcuts }
  for (const command of SHORTCUT_COMMANDS) {
    if (isAccelerator(raw[command])) shortcuts[command] = raw[command]
  }
  const onboarding = (
    typeof o.onboarding === 'object' && o.onboarding ? o.onboarding : {}
  ) as Record<string, unknown>
  const backup = (typeof o.autoBackup === 'object' && o.autoBackup ? o.autoBackup : {}) as Record<
    string,
    unknown
  >
  const editorFont = typeof o.editorFont === 'string' ? o.editorFont.trim() : ''
  return {
    theme: THEMES.includes(o.theme as ThemeSetting) ? (o.theme as ThemeSetting) : base.theme,
    language: LANGUAGES.includes(o.language as Language) ? (o.language as Language) : base.language,
    uiScale: UI_SCALES.includes(o.uiScale as number) ? (o.uiScale as number) : base.uiScale,
    editorFontSize:
      Number.isInteger(o.editorFontSize) &&
      (o.editorFontSize as number) >= EDITOR_FONT_SIZE.min &&
      (o.editorFontSize as number) <= EDITOR_FONT_SIZE.max
        ? (o.editorFontSize as number)
        : base.editorFontSize,
    editorFont: editorFont && editorFont.length <= 120 ? editorFont : base.editorFont,
    editorLineHeight: inRange(o.editorLineHeight, EDITOR_LINE_HEIGHT, base.editorLineHeight),
    focusWidth: inRange(o.focusWidth, FOCUS_WIDTH, base.focusWidth),
    shortcuts,
    onboarding: {
      welcomeVersion: version(onboarding.welcomeVersion, base.onboarding.welcomeVersion),
      completedTourVersion: version(
        onboarding.completedTourVersion,
        base.onboarding.completedTourVersion
      ),
      dismissedTourVersion: version(
        onboarding.dismissedTourVersion,
        base.onboarding.dismissedTourVersion
      )
    },
    autoBackup: {
      enabled: typeof backup.enabled === 'boolean' ? backup.enabled : base.autoBackup.enabled,
      intervalMinutes: oneOf(
        backup.intervalMinutes,
        BACKUP_INTERVALS,
        base.autoBackup.intervalMinutes
      ),
      retentionCount: oneOf(
        backup.retentionCount,
        BACKUP_RETENTIONS,
        base.autoBackup.retentionCount
      )
    }
  }
}

function oneOf(value: unknown, allowed: readonly number[], fallback: number): number {
  return typeof value === 'number' && allowed.includes(value) ? value : fallback
}

/** A whole number >= 0; anything else keeps the previous value. */
function version(value: unknown, fallback: number): number {
  return Number.isInteger(value) && (value as number) >= 0 ? (value as number) : fallback
}

/** A finite number inside the limits; anything else keeps the previous value. */
function inRange(value: unknown, range: { min: number; max: number }, fallback: number): number {
  return typeof value === 'number' &&
    Number.isFinite(value) &&
    value >= range.min &&
    value <= range.max
    ? value
    : fallback
}
