import {
  ALargeSmall,
  Languages,
  Maximize2,
  Minus,
  Monitor,
  Moon,
  Plus,
  RotateCcw,
  Sun,
  Type,
  X,
  ZoomIn
} from 'lucide-react'
import { LANGUAGE_NAMES } from '../../../shared/messages'
import {
  DEFAULT_SETTINGS,
  EDITOR_FONT_SIZE,
  EDITOR_LINE_HEIGHT,
  FOCUS_WIDTH,
  LANGUAGES,
  THEMES,
  UI_SCALES,
  stepUiScale,
  type Language
} from '../../../shared/settings'
import { useSettings, useT } from '../stores/settings'
import { BackupSettings } from './BackupSettings'
import { FontPicker } from './FontPicker'
import { ShortcutSettings } from './ShortcutSettings'

const THEME_ICON = { system: Monitor, light: Sun, dark: Moon }

export function SettingsPage({ onClose }: { onClose(): void }): React.JSX.Element {
  const t = useT()
  const settings = useSettings((s) => s.settings)
  const update = useSettings((s) => s.update)
  const { uiScale, editorFontSize, editorFont, editorLineHeight, focusWidth } = settings

  return (
    <main className="editor settings-page">
      <div className="editor-head">
        <h2>{t('settings.title')}</h2>
        <button className="ghost" onClick={onClose}>
          <X />
          {t('common.close')}
        </button>
      </div>

      <section className="settings-group">
        <h3>{t('settings.appearance')}</h3>
        <div className="settings-row">
          <span className="settings-label">
            <Sun />
            {t('settings.theme')}
          </span>
          <div className="segmented" role="radiogroup" aria-label={t('settings.theme')}>
            {THEMES.map((theme) => {
              const Icon = THEME_ICON[theme]
              return (
                <button
                  key={theme}
                  role="radio"
                  aria-checked={settings.theme === theme}
                  className={settings.theme === theme ? 'selected' : ''}
                  onClick={() => void update({ theme })}
                >
                  <Icon />
                  {t(`settings.theme.${theme}`)}
                </button>
              )
            })}
          </div>
        </div>

        <div className="settings-row">
          <span className="settings-text">
            <span className="settings-label">
              <ZoomIn />
              {t('settings.uiScale')}
            </span>
            <span className="settings-hint">{t('settings.uiScaleHint')}</span>
          </span>
          <div className="stepper">
            <button
              className="icon-btn"
              disabled={uiScale <= UI_SCALES[0]}
              onClick={() => void update({ uiScale: stepUiScale(uiScale, -1) })}
              title={t('settings.decrease')}
              aria-label={t('settings.decrease')}
            >
              <Minus />
            </button>
            <select
              aria-label={t('settings.uiScale')}
              value={uiScale}
              onChange={(e) => void update({ uiScale: Number(e.target.value) })}
            >
              {UI_SCALES.map((s) => (
                <option key={s} value={s}>
                  {Math.round(s * 100)}%
                </option>
              ))}
            </select>
            <button
              className="icon-btn"
              disabled={uiScale >= UI_SCALES[UI_SCALES.length - 1]}
              onClick={() => void update({ uiScale: stepUiScale(uiScale, 1) })}
              title={t('settings.increase')}
              aria-label={t('settings.increase')}
            >
              <Plus />
            </button>
            <button
              className="icon-btn"
              disabled={uiScale === DEFAULT_SETTINGS.uiScale}
              onClick={() => void update({ uiScale: DEFAULT_SETTINGS.uiScale })}
              title={t('settings.reset')}
              aria-label={t('settings.reset')}
            >
              <RotateCcw />
            </button>
          </div>
        </div>

        <div className="settings-row">
          <span className="settings-text">
            <span className="settings-label">
              <Type />
              {t('settings.fontFamily')}
            </span>
            <span className="settings-hint">{t('settings.fontFamilyHint')}</span>
          </span>
          <FontPicker value={editorFont} onChange={(font) => void update({ editorFont: font })} />
        </div>

        <div className="settings-row">
          <span className="settings-text">
            <span className="settings-label">
              <ALargeSmall />
              {t('settings.fontSize')}
            </span>
            <span className="settings-hint">{t('settings.fontSizeHint')}</span>
          </span>
          <div className="stepper">
            <button
              className="icon-btn"
              disabled={editorFontSize <= EDITOR_FONT_SIZE.min}
              onClick={() => void update({ editorFontSize: editorFontSize - 1 })}
              title={t('settings.decrease')}
              aria-label={t('settings.decrease')}
            >
              <Minus />
            </button>
            <input
              type="range"
              min={EDITOR_FONT_SIZE.min}
              max={EDITOR_FONT_SIZE.max}
              step={1}
              value={editorFontSize}
              aria-label={t('settings.fontSize')}
              onChange={(e) => void update({ editorFontSize: Number(e.target.value) })}
            />
            <button
              className="icon-btn"
              disabled={editorFontSize >= EDITOR_FONT_SIZE.max}
              onClick={() => void update({ editorFontSize: editorFontSize + 1 })}
              title={t('settings.increase')}
              aria-label={t('settings.increase')}
            >
              <Plus />
            </button>
            <span className="stepper-value">{editorFontSize}px</span>
            <button
              className="icon-btn"
              disabled={editorFontSize === DEFAULT_SETTINGS.editorFontSize}
              onClick={() => void update({ editorFontSize: DEFAULT_SETTINGS.editorFontSize })}
              title={t('settings.reset')}
              aria-label={t('settings.reset')}
            >
              <RotateCcw />
            </button>
          </div>
        </div>

        <div className="settings-row">
          <span className="settings-text">
            <span className="settings-label">
              <ALargeSmall />
              {t('settings.lineHeight')}
            </span>
            <span className="settings-hint">{t('settings.lineHeightHint')}</span>
          </span>
          <div className="stepper">
            <input
              type="range"
              min={EDITOR_LINE_HEIGHT.min}
              max={EDITOR_LINE_HEIGHT.max}
              step={EDITOR_LINE_HEIGHT.step}
              value={editorLineHeight}
              aria-label={t('settings.lineHeight')}
              onChange={(e) => void update({ editorLineHeight: Number(e.target.value) })}
            />
            <span className="stepper-value">{editorLineHeight.toFixed(1)}</span>
            <button
              className="icon-btn"
              disabled={editorLineHeight === DEFAULT_SETTINGS.editorLineHeight}
              onClick={() => void update({ editorLineHeight: DEFAULT_SETTINGS.editorLineHeight })}
              title={t('settings.reset')}
              aria-label={t('settings.reset')}
            >
              <RotateCcw />
            </button>
          </div>
        </div>

        <div className="settings-row">
          <span className="settings-text">
            <span className="settings-label">
              <Maximize2 />
              {t('settings.focusWidth')}
            </span>
            <span className="settings-hint">{t('settings.focusWidthHint')}</span>
          </span>
          <div className="stepper">
            <input
              type="range"
              min={FOCUS_WIDTH.min}
              max={FOCUS_WIDTH.max}
              step={FOCUS_WIDTH.step}
              value={focusWidth}
              aria-label={t('settings.focusWidth')}
              onChange={(e) => void update({ focusWidth: Number(e.target.value) })}
            />
            <span className="stepper-value">{focusWidth}px</span>
            <button
              className="icon-btn"
              disabled={focusWidth === DEFAULT_SETTINGS.focusWidth}
              onClick={() => void update({ focusWidth: DEFAULT_SETTINGS.focusWidth })}
              title={t('settings.reset')}
              aria-label={t('settings.reset')}
            >
              <RotateCcw />
            </button>
          </div>
        </div>
        <p className="font-preview">{t('settings.fontPreview')}</p>
      </section>

      <section className="settings-group">
        <h3>{t('settings.general')}</h3>
        <div className="settings-row">
          <label className="settings-label" htmlFor="settings-language">
            <Languages />
            {t('settings.language')}
          </label>
          <select
            id="settings-language"
            value={settings.language}
            onChange={(e) => void update({ language: e.target.value as Language })}
          >
            {LANGUAGES.map((lang) => (
              <option key={lang} value={lang}>
                {LANGUAGE_NAMES[lang]}
              </option>
            ))}
          </select>
        </div>
      </section>

      <BackupSettings />

      <ShortcutSettings />
    </main>
  )
}
