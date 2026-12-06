import { CloudAvatar } from '../components/CloudAvatar'

export function TeamAvatar({
  name,
  avatar,
  size = 'small'
}: {
  name: string
  avatar: string | null
  size?: 'small' | 'large'
}): React.JSX.Element {
  return (
    <span className={`team-avatar ${size}`} aria-hidden>
      <CloudAvatar name={name} avatar={avatar} />
    </span>
  )
}
