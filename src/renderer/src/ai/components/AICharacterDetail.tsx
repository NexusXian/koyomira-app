import { X } from 'lucide-react'
import { createPortal } from 'react-dom'
import type { Character } from '../../../../shared/types'
import { Avatar } from '../../components/Avatar'
import { useT } from '../../stores/settings'

export function AICharacterDetail({
  character,
  onClose
}: {
  character: Character
  onClose(): void
}): React.JSX.Element {
  const t = useT()

  return createPortal(
    <div className="modal-backdrop" onMouseDown={onClose}>
      <div
        className="modal ai-character-modal"
        onMouseDown={(event) => event.stopPropagation()}
        role="dialog"
        aria-modal="true"
        aria-label={t('ai.character.title')}
      >
        <div className="ai-character-head">
          <Avatar character={character} size="large" />
          <div>
            <h3>{character.name}</h3>
            <span className="muted-inline">{t('ai.character.title')}</span>
          </div>
          <button
            type="button"
            className="icon-btn"
            title={t('common.close')}
            aria-label={t('common.close')}
            onClick={onClose}
          >
            <X />
          </button>
        </div>
        <dl className="ai-character-fields">
          <dt>{t('ai.character.selfRef')}</dt>
          <dd>{character.firstPerson || t('ai.character.empty')}</dd>
          <dt>{t('ai.character.speechStyle')}</dt>
          <dd>{character.speechStyle || t('ai.character.empty')}</dd>
          <dt>{t('ai.character.color')}</dt>
          <dd className="ai-character-color">
            <span style={{ background: character.color }} />
            {character.color}
          </dd>
          <dt>{t('ai.character.profile')}</dt>
          <dd className="ai-character-profile">{character.profile || t('ai.character.empty')}</dd>
        </dl>
        <div className="row-actions modal-actions">
          <button type="button" className="ghost" onClick={onClose}>
            <X />
            {t('common.close')}
          </button>
        </div>
      </div>
    </div>,
    document.body
  )
}
