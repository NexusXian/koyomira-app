import { Languages, X } from 'lucide-react'
import { LANGUAGE_NAMES } from '../../../shared/messages'
import { LANGUAGES, type Language } from '../../../shared/settings'
import { useSettings, useT } from '../stores/settings'
import { AppearanceSettings } from './AppearanceSettings'
import { BackupSettings } from './BackupSettings'
import { AISettings } from './AISettings'
import { CloudSettings } from './CloudSettings'
import { ShortcutSettings } from './ShortcutSettings'
import { UpdateSettings } from './UpdateSettings'

export function SettingsPage({ onClose }: { onClose(): void }): React.JSX.Element {
  const t = useT()
  const settings = useSettings((s) => s.settings)
  const update = useSettings((s) => s.update)

  return (
    <main className="editor settings-page" data-tour="settings-page">
      <div className="editor-head">
        <h2>{t('settings.title')}</h2>
        <button className="ghost" onClick={onClose}>
          <X />
          {t('common.close')}
        </button>
      </div>

      <AppearanceSettings />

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

      <AISettings />

      <CloudSettings />

      <BackupSettings />

      <ShortcutSettings />

      <UpdateSettings />
    </main>
  )
}
