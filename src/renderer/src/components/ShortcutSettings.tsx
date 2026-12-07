import { useEffect, useState } from 'react'
import { Keyboard, RotateCcw, TriangleAlert } from 'lucide-react'
import {
  DEFAULT_SHORTCUTS,
  isAccelerator,
  SHORTCUT_COMMANDS,
  type ShortcutCommand
} from '../../../shared/settings'
import type { MessageKey } from '../../../shared/messages'
import { useSettings, useT } from '../stores/settings'
import { acceleratorFromEvent, formatAccelerator, shortcutConflicts } from '../utils/shortcuts'

const COMMAND_KEY: Record<ShortcutCommand, MessageKey> = {
  save: 'menu.save',
  find: 'menu.find',
  undo: 'history.undo',
  redo: 'history.redo',
  insertDialogue: 'line.insertDialogue',
  insertStage: 'line.insertStage',
  moveLineUp: 'shortcut.moveLineUp',
  moveLineDown: 'shortcut.moveLineDown'
}

const MODIFIER_KEYS = new Set(['Meta', 'Control', 'Shift', 'Alt'])

/** Lists every command with its keys; click a key to record a new combination. */
export function ShortcutSettings(): React.JSX.Element {
  const t = useT()
  const shortcuts = useSettings((s) => s.settings.shortcuts)
  const update = useSettings((s) => s.update)
  const [recording, setRecording] = useState<ShortcutCommand | null>(null)
  const isMac = window.api.platform === 'darwin'

  useEffect(() => {
    if (!recording) return
    const onKeyDown = (e: KeyboardEvent): void => {
      e.preventDefault()
      e.stopPropagation()
      if (e.key === 'Escape') {
        setRecording(null)
        return
      }
      // Modifiers alone are not a shortcut; wait for the key they combine with.
      if (MODIFIER_KEYS.has(e.key)) return
      const accelerator = acceleratorFromEvent(e, isMac)
      setRecording(null)
      if (isAccelerator(accelerator)) {
        void update({ shortcuts: { ...shortcuts, [recording]: accelerator } })
      }
    }
    window.addEventListener('keydown', onKeyDown, true)
    return () => window.removeEventListener('keydown', onKeyDown, true)
  }, [recording, isMac, update, shortcuts])

  return (
    <section className="settings-group" data-tour="settings-shortcuts">
      <h3>{t('settings.shortcuts')}</h3>
      <ul className="shortcut-list">
        {SHORTCUT_COMMANDS.map((command) => {
          const conflicts = shortcutConflicts(shortcuts, command)
          return (
            <li key={command} className="settings-row shortcut-row">
              <span className="settings-text">
                <span className="settings-label">
                  <Keyboard />
                  {t(COMMAND_KEY[command])}
                </span>
                {conflicts.length > 0 && (
                  <span className="field-error">
                    <TriangleAlert />
                    {t('shortcut.conflict', {
                      names: conflicts.map((c) => t(COMMAND_KEY[c])).join('、')
                    })}
                  </span>
                )}
              </span>
              <div className="stepper">
                <button
                  type="button"
                  className={`shortcut-keys ${recording === command ? 'recording' : ''}`}
                  aria-label={t('shortcut.record', { name: t(COMMAND_KEY[command]) })}
                  onClick={() => setRecording((r) => (r === command ? null : command))}
                >
                  {recording === command
                    ? t('shortcut.pressKeys')
                    : formatAccelerator(shortcuts[command], isMac)}
                </button>
                <button
                  type="button"
                  className="icon-btn"
                  disabled={shortcuts[command] === DEFAULT_SHORTCUTS[command]}
                  onClick={() =>
                    void update({
                      shortcuts: { ...shortcuts, [command]: DEFAULT_SHORTCUTS[command] }
                    })
                  }
                  title={t('settings.reset')}
                  aria-label={t('settings.reset')}
                >
                  <RotateCcw />
                </button>
              </div>
            </li>
          )
        })}
      </ul>
      <p className="settings-hint">{t('shortcut.hint')}</p>
    </section>
  )
}
