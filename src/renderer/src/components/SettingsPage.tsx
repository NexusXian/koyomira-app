import { LANGUAGE_NAMES } from '../../../shared/messages'
import { LANGUAGES, THEMES, type Language } from '../../../shared/settings'
import { useSettings, useT } from '../stores/settings'

export function SettingsPage({ onClose }: { onClose(): void }): React.JSX.Element {
  const t = useT()
  const settings = useSettings((s) => s.settings)
  const update = useSettings((s) => s.update)

  return (
    <main className="editor settings-page">
      <div className="editor-head">
        <h2>{t('settings.title')}</h2>
        <button className="ghost" onClick={onClose}>
          {t('common.close')}
        </button>
      </div>

      <section className="settings-group">
        <h3>{t('settings.appearance')}</h3>
        <div className="settings-row">
          <span className="settings-label">{t('settings.theme')}</span>
          <div className="segmented" role="radiogroup" aria-label={t('settings.theme')}>
            {THEMES.map((theme) => (
              <button
                key={theme}
                role="radio"
                aria-checked={settings.theme === theme}
                className={settings.theme === theme ? 'selected' : ''}
                onClick={() => void update({ theme })}
              >
                {t(`settings.theme.${theme}`)}
              </button>
            ))}
          </div>
        </div>
      </section>

      <section className="settings-group">
        <h3>{t('settings.general')}</h3>
        <div className="settings-row">
          <label className="settings-label" htmlFor="settings-language">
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
    </main>
  )
}
