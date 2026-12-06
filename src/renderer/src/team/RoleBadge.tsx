import { useT } from '../stores/settings'
import { roleLabel } from './helpers'

export function RoleBadge({ role }: { role: string }): React.JSX.Element {
  const t = useT()
  return <span className={`badge team-role ${role}`}>{t(roleLabel(role))}</span>
}
