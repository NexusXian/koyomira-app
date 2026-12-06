import type { MessageKey } from '../../../shared/messages'
import { ROLE_PERMISSIONS, type TeamPermission, type TeamProjectRole } from '../../../shared/team'

/** The permissions an override may set, grouped for the project members dialog. */
export const PERMISSION_GROUPS: Array<{ label: MessageKey; perms: readonly TeamPermission[] }> = [
  { label: 'team.perm.project', perms: ['project.read', 'project.update'] },
  {
    label: 'team.perm.chapter',
    perms: ['chapter.read', 'chapter.create', 'chapter.update', 'chapter.delete']
  },
  { label: 'team.perm.character', perms: ['character.read', 'character.update'] },
  { label: 'team.perm.term', perms: ['term.read', 'term.update'] },
  { label: 'team.perm.branch', perms: ['branch.create', 'branch.merge'] },
  {
    label: 'team.perm.annotation',
    perms: ['annotation.create', 'annotation.update', 'annotation.resolve']
  },
  {
    label: 'team.perm.suggestion',
    perms: ['suggestion.create', 'suggestion.accept', 'suggestion.reject']
  }
]

/** The permission points an override may carry. */
export const OVERRIDABLE: readonly TeamPermission[] = PERMISSION_GROUPS.flatMap(
  (group) => group.perms
)

/** What a project role grants when the override lists no permissions of its own. */
export function projectRolePermissions(role: TeamProjectRole): TeamPermission[] {
  return ROLE_PERMISSIONS[role].filter((perm) => OVERRIDABLE.includes(perm))
}

export function permissionLabel(perm: TeamPermission): MessageKey {
  return `team.perm.${perm}` as MessageKey
}

export function roleLabel(role: string): MessageKey {
  return `team.role.${role}` as MessageKey
}

/** A revision's time in the interface language, or the empty string. */
export function formatTime(language: string, value: string | null | undefined): string {
  if (!value) return ''
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return ''
  return date.toLocaleString(language, {
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit'
  })
}
