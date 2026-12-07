import {
  ALargeSmall,
  Maximize2,
  Minus,
  Monitor,
  Moon,
  Palette,
  Paintbrush,
  Pipette,
  Plus,
  RotateCcw,
  Rows3,
  ScrollText,
  Sun,
  Type,
  ZoomIn,
  type LucideIcon
} from 'lucide-react'
import type { CSSProperties } from 'react'
import {
  ACCENT_PRESETS,
  COLOR_PALETTES,
  DEFAULT_SETTINGS,
  DENSITIES,
  EDITOR_FONT_SIZE,
  EDITOR_LINE_HEIGHT,
  EDITOR_SURFACES,
  FOCUS_WIDTH,
  THEMES,
  UI_SCALES,
  stepUiScale,
  type ColorPalette,
  type EditorSurface,
  type ThemeSetting
} from '../../../shared/settings'
import { useSettings, useT } from '../stores/settings'
import { FontPicker } from './FontPicker'
import { PresetPicker } from './PresetPicker'

const THEME_ICON: Record<ThemeSetting, LucideIcon> = { system: Monitor, light: Sun, dark: Moon }

interface Choice<T extends string> {
  id: T
  label: string
  icon?: LucideIcon
}

/** A segmented radio group for a few options. */
function Segmented<T extends string>({
  label,
  options,
  value,
  onChange
}: {
  label: string
  options: readonly Choice<T>[]
  value: T
  onChange(id: T): void
}): React.JSX.Element {
  return (
    <div className="segmented" role="radiogroup" aria-label={label}>
      {options.map(({ id, label: text, icon: Icon }) => (
        <button
          key={id}
          role="radio"
          aria-checked={value === id}
          className={value === id ? 'selected' : ''}
          onClick={() => onChange(id)}
        >
          {Icon && <Icon />}
          {text}
        </button>
      ))}
    </div>
  )
}

/** A miniature window in the palette's colors; the data attribute brings its tokens along. */
function PaletteSwatch({ id }: { id: ColorPalette }): React.JSX.Element {
  return (
    <span className="preset-swatch palette-swatch" data-palette={id} aria-hidden="true">
      <span className="swatch-accent" />
    </span>
  )
}

function SurfaceSwatch({ id }: { id: EditorSurface }): React.JSX.Element {
  return (
    <span className="preset-swatch surface-swatch" data-surface={id} aria-hidden="true">
      <span className="swatch-line" />
      <span className="swatch-line" />
      <span className="swatch-line" />
    </span>
  )
}

function AccentPicker({
  value,
  onChange
}: {
  value: string | null
  onChange(color: string | null): void
}): React.JSX.Element {
  const t = useT()
  const isCustom = value !== null && !ACCENT_PRESETS.includes(value)
  return (
    <div className="color-picker">
      <div className="swatch-grid" role="radiogroup" aria-label={t('settings.accent')}>
        <button
          type="button"
          role="radio"
          aria-checked={value === null}
          className={`swatch auto ${value === null ? 'selected' : ''}`}
          style={{ '--swatch': 'var(--palette-accent)' } as CSSProperties}
          title={t('settings.accentAuto')}
          aria-label={t('settings.accentAuto')}
          onClick={() => onChange(null)}
        >
          <Palette />
        </button>
        {ACCENT_PRESETS.map((color) => (
          <button
            key={color}
            type="button"
            role="radio"
            aria-checked={value === color}
            className={`swatch ${value === color ? 'selected' : ''}`}
            style={{ '--swatch': color } as CSSProperties}
            title={color}
            onClick={() => onChange(color)}
          />
        ))}
        <label
          className={`swatch custom ${isCustom ? 'selected' : ''}`}
          style={isCustom ? ({ '--swatch': value } as CSSProperties) : undefined}
          title={t('settings.accentCustom')}
        >
          <Pipette className="custom-icon" />
          <input
            type="color"
            value={isCustom ? value : ACCENT_PRESETS[0]}
            aria-label={t('settings.accentCustom')}
            onChange={(e) => onChange(e.target.value)}
          />
        </label>
      </div>
    </div>
  )
}

export function AppearanceSettings(): React.JSX.Element {
  const t = useT()
  const settings = useSettings((s) => s.settings)
  const update = useSettings((s) => s.update)
  const { uiScale, editorFontSize, editorFont, editorLineHeight, focusWidth } = settings

  return (
    <>
      <section className="settings-group" data-tour="settings-appearance">
        <h3>{t('settings.appTheme')}</h3>
        <div className="settings-row">
          <span className="settings-label">
            <Sun />
            {t('settings.theme')}
          </span>
          <Segmented
            label={t('settings.theme')}
            options={THEMES.map((id) => ({
              id,
              label: t(`settings.theme.${id}`),
              icon: THEME_ICON[id]
            }))}
            value={settings.theme}
            onChange={(theme) => void update({ theme })}
          />
        </div>

        <div className="settings-row column">
          <span className="settings-text">
            <span className="settings-label">
              <Palette />
              {t('settings.palette')}
            </span>
            <span className="settings-hint">{t('settings.paletteHint')}</span>
          </span>
          <PresetPicker
            label={t('settings.palette')}
            value={settings.colorPalette}
            onChange={(colorPalette) => void update({ colorPalette })}
            presets={COLOR_PALETTES.map((id) => ({
              id,
              label: t(`settings.palette.${id}`),
              swatch: <PaletteSwatch id={id} />
            }))}
          />
        </div>

        <div className="settings-row">
          <span className="settings-text">
            <span className="settings-label">
              <Paintbrush />
              {t('settings.accent')}
            </span>
            <span className="settings-hint">{t('settings.accentHint')}</span>
          </span>
          <AccentPicker
            value={settings.accentColor}
            onChange={(accentColor) => void update({ accentColor })}
          />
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
      </section>

      <section className="settings-group">
        <h3>{t('settings.editor')}</h3>
        <div className="settings-row column">
          <span className="settings-text">
            <span className="settings-label">
              <ScrollText />
              {t('settings.surface')}
            </span>
            <span className="settings-hint">{t('settings.surfaceHint')}</span>
          </span>
          <PresetPicker
            label={t('settings.surface')}
            value={settings.editorSurface}
            onChange={(editorSurface) => void update({ editorSurface })}
            presets={EDITOR_SURFACES.map((id) => ({
              id,
              label: t(`settings.surface.${id}`),
              swatch: <SurfaceSwatch id={id} />
            }))}
          />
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
        <h3>{t('settings.workspace')}</h3>
        <div className="settings-row">
          <span className="settings-text">
            <span className="settings-label">
              <Rows3 />
              {t('settings.density')}
            </span>
            <span className="settings-hint">{t('settings.densityHint')}</span>
          </span>
          <Segmented
            label={t('settings.density')}
            options={DENSITIES.map((id) => ({ id, label: t(`settings.density.${id}`) }))}
            value={settings.density}
            onChange={(density) => void update({ density })}
          />
        </div>
      </section>
    </>
  )
}
