export function CloudAvatar({
  name,
  avatar
}: {
  name: string
  avatar: string | null
}): React.JSX.Element {
  return (
    <span className="cloud-avatar" aria-hidden>
      {avatar ? <img src={avatar} alt="" draggable={false} /> : Array.from(name)[0]}
    </span>
  )
}
