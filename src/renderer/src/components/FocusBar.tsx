import { useState } from 'react'
import { Maximize, Minimize, X } from 'lucide-react'
import { DEFAULT_SETTINGS, EDITOR_LINE_HEIGHT, FOCUS_WIDTH } from '../../../shared/settings'
import { useLayout } from '../stores/layout'
import { useSettings, useT } from '../stores/settings'

/** Small toolbar shown over the editor while focus mode is on. */
export function FocusBar(): React.JSX.Element {
  const t = useT()
  const settings = useSettings((s) => s.settings)
  const update = useSettings((s) => s.update)
  const setFocusMode = useLayout((s) => s.setFocusMode)
  const [fullscreen, setFullscreen] = useState(false)

  return (
    <div className="focus-bar glass">
      <span className="focus-title">{t('focus.title')}</span>
      <label>
        {t('focus.width')}
        <input
          type="range"
          min={FOCUS_WIDTH.min}
          max={FOCUS_WIDTH.max}
          step={FOCUS_WIDTH.step}
          value={settings.focusWidth}
          onChange={(e) => void update({ focusWidth: Number(e.target.value) })}
        />
        <span className="stepper-value">{settings.focusWidth}px</span>
      </label>
      <label>
        {t('focus.lineHeight')}
        <input
          type="range"
          min={EDITOR_LINE_HEIGHT.min}
          max={EDITOR_LINE_HEIGHT.max}
          step={EDITOR_LINE_HEIGHT.step}
          value={settings.editorLineHeight}
          onChange={(e) => void update({ editorLineHeight: Number(e.target.value) })}
        />
        <span className="stepper-value">{settings.editorLineHeight.toFixed(1)}</span>
      </label>
      <button
        className="ghost"
        onClick={async () => setFullscreen(await window.api.app.toggleFullScreen())}
      >
        {fullscreen ? <Minimize /> : <Maximize />}
        {t('focus.fullscreen')}
      </button>
      <button
        className="ghost"
        title={t('focus.reset')}
        onClick={() =>
          void update({
            focusWidth: DEFAULT_SETTINGS.focusWidth,
            editorLineHeight: DEFAULT_SETTINGS.editorLineHeight
          })
        }
      >
        {t('focus.reset')}
      </button>
      <button className="primary" onClick={() => setFocusMode(false)}>
        <X />
        {t('focus.exit')}
      </button>
    </div>
  )
}
