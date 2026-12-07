import { app, BrowserWindow, nativeTheme } from 'electron'
import { readFileSync, renameSync, writeFileSync } from 'fs'
import { join } from 'path'
import {
  BACKUP_INTERVALS,
  BACKUP_RETENTION,
  COLOR_PALETTES,
  DEFAULT_SETTINGS,
  DENSITIES,
  EDITOR_FONT_SIZE,
  EDITOR_LINE_HEIGHT,
  EDITOR_SURFACES,
  FOCUS_WIDTH,
  hexColor,
  isAccelerator,
  LANGUAGES,
  SHORTCUT_COMMANDS,
  THEMES,
  UI_SCALES,
  type AppSettings,
  type Language,
  type ThemeSetting
} from '../shared/settings'
import { AI_LIMITS, AI_REASONING_EFFORTS, type AIConfig } from '../shared/ai'
import { UPDATE_CHANNELS } from '../shared/updater'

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
  const ai = (typeof o.ai === 'object' && o.ai ? o.ai : {}) as Record<string, unknown>
  const editorFont = typeof o.editorFont === 'string' ? o.editorFont.trim() : ''
  const accentColor = hexColor(o.accentColor)
  return {
    theme: THEMES.includes(o.theme as ThemeSetting) ? (o.theme as ThemeSetting) : base.theme,
    colorPalette: choice(o.colorPalette, COLOR_PALETTES, base.colorPalette),
    accentColor: accentColor === undefined ? base.accentColor : accentColor,
    editorSurface: choice(o.editorSurface, EDITOR_SURFACES, base.editorSurface),
    density: choice(o.density, DENSITIES, base.density),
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
      ),
      seenTours: seenTours(onboarding.seenTours, base.onboarding.seenTours)
    },
    autoBackup: {
      enabled: typeof backup.enabled === 'boolean' ? backup.enabled : base.autoBackup.enabled,
      intervalMinutes: oneOf(
        backup.intervalMinutes,
        BACKUP_INTERVALS,
        base.autoBackup.intervalMinutes
      ),
      retentionCount:
        Number.isInteger(backup.retentionCount) &&
        (backup.retentionCount as number) >= BACKUP_RETENTION.min &&
        (backup.retentionCount as number) <= BACKUP_RETENTION.max
          ? (backup.retentionCount as number)
          : base.autoBackup.retentionCount
    },
    ai: sanitizeAI(ai, base.ai),
    updateChannel: choice(o.updateChannel, UPDATE_CHANNELS, base.updateChannel)
  }
}

function sanitizeAI(value: Record<string, unknown>, base: AIConfig): AIConfig {
  return {
    enabled: typeof value.enabled === 'boolean' ? value.enabled : base.enabled,
    defaultProviderId: optionalId(value.defaultProviderId, base.defaultProviderId),
    defaultModelId: optionalId(value.defaultModelId, base.defaultModelId),
    reasoningEffort: choice(value.reasoningEffort, AI_REASONING_EFFORTS, base.reasoningEffort),
    temperature:
      typeof value.temperature === 'number' &&
      Number.isFinite(value.temperature) &&
      value.temperature >= AI_LIMITS.temperature.min &&
      value.temperature <= AI_LIMITS.temperature.max
        ? value.temperature
        : base.temperature,
    maxOutputTokens:
      Number.isInteger(value.maxOutputTokens) &&
      (value.maxOutputTokens as number) >= AI_LIMITS.maxOutputTokens.min &&
      (value.maxOutputTokens as number) <= AI_LIMITS.maxOutputTokens.max
        ? (value.maxOutputTokens as number)
        : base.maxOutputTokens,
    timeoutMs:
      Number.isInteger(value.timeoutMs) &&
      (value.timeoutMs as number) >= AI_LIMITS.timeoutMs.min &&
      (value.timeoutMs as number) <= AI_LIMITS.timeoutMs.max
        ? (value.timeoutMs as number)
        : base.timeoutMs
  }
}

/** undefined keeps the previous value; null clears it; other values must be short strings. */
function optionalId(value: unknown, fallback: string | null): string | null {
  if (value === undefined) return fallback
  if (value === null) return null
  if (typeof value !== 'string') return fallback
  const id = value.trim()
  if (!id) return null
  return id.length <= AI_LIMITS.modelId.max ? id : fallback
}

function oneOf(value: unknown, allowed: readonly number[], fallback: number): number {
  return typeof value === 'number' && allowed.includes(value) ? value : fallback
}

function choice<T extends string>(value: unknown, allowed: readonly T[], fallback: T): T {
  return typeof value === 'string' && allowed.includes(value as T) ? (value as T) : fallback
}

/** A whole number >= 0; anything else keeps the previous value. */
function version(value: unknown, fallback: number): number {
  return Number.isInteger(value) && (value as number) >= 0 ? (value as number) : fallback
}

/** Unique short tour ids, capped; anything else keeps the previous list. */
function seenTours(value: unknown, fallback: string[]): string[] {
  if (!Array.isArray(value)) return fallback
  const ids = value.filter(
    (id): id is string => typeof id === 'string' && id.length > 0 && id.length <= 40
  )
  return [...new Set(ids)].slice(0, 50)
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
