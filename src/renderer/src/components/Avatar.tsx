import type { Character } from '../../../shared/types'

interface Props {
  character: Pick<Character, 'name' | 'color' | 'avatar'>
  size?: 'small' | 'medium' | 'large'
}

export function Avatar({ character, size = 'medium' }: Props): React.JSX.Element {
  return (
    <span
      className={`avatar ${size}`}
      style={{ '--char-color': character.color } as React.CSSProperties}
    >
      {character.avatar ? (
        <img src={character.avatar} alt="" draggable={false} />
      ) : (
        character.name.slice(0, 1)
      )}
    </span>
  )
}
