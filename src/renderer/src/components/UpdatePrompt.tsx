import { Download, Rocket, TriangleAlert } from 'lucide-react'
import { useState } from 'react'
import { useT } from '../stores/settings'
import { useUpdater } from '../stores/updater'

/** Asks to install a required update; "later" hides it until another version is offered. */
export function UpdatePrompt(): React.JSX.Element | null {
  const t = useT()
  const state = useUpdater((s) => s.state)
  const download = useUpdater((s) => s.download)
  const install = useUpdater((s) => s.install)
  const [dismissed, setDismissed] = useState<string | null>(null)

  const { status, forceUpdate, latestVersion } = state
  const waiting = status === 'available' || status === 'downloaded'
  if (!forceUpdate || !latestVersion || !waiting || dismissed === latestVersion) return null

  return (
    <div className="modal-backdrop">
      <div
        className="modal update-prompt"
        role="alertdialog"
        aria-modal="true"
        aria-labelledby="update-prompt-title"
      >
        <h2 id="update-prompt-title">
          <TriangleAlert />
          {t('update.prompt.title')}
        </h2>
        <p>{t('update.available', { version: latestVersion })}</p>
        <p>{t('update.required')}</p>
        {status === 'downloaded' && <p className="settings-hint">{t('update.prompt.hint')}</p>}
        <div className="row-actions modal-actions">
          <button autoFocus onClick={() => setDismissed(latestVersion)}>
            {t('update.later')}
          </button>
          {status === 'downloaded' ? (
            <button className="primary" onClick={() => void install()}>
              <Rocket />
              {t('update.install')}
            </button>
          ) : (
            <button className="primary" onClick={() => void download()}>
              <Download />
              {t('update.download')}
            </button>
          )}
        </div>
      </div>
    </div>
  )
}
