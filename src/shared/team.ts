import type { ID } from './types'

export type TeamRole = 'owner' | 'admin' | 'writer' | 'reviewer'
export type TeamProjectRole = 'writer' | 'reviewer'

/** Permission points the server grants; the workspace.* ones follow the workspace role only. */
export type TeamPermission =
  | 'workspace.update'
  | 'workspace.delete'
  | 'workspace.transfer'
  | 'member.manage'
  | 'project.create'
  | 'project.read'
  | 'project.update'
  | 'project.delete'
  | 'project.manage'
  | 'chapter.read'
  | 'chapter.create'
  | 'chapter.update'
  | 'chapter.delete'
  | 'character.read'
  | 'character.update'
  | 'term.read'
  | 'term.update'
  | 'branch.create'
  | 'branch.merge'
  | 'annotation.create'
  | 'annotation.update'
  | 'annotation.resolve'
  | 'suggestion.create'
  | 'suggestion.accept'
  | 'suggestion.reject'

export const TEAM_ROLES: readonly TeamRole[] = ['owner', 'admin', 'writer', 'reviewer']
export const ASSIGNABLE_ROLES: readonly TeamRole[] = ['admin', 'writer', 'reviewer']

export type InvitationStatus = 'pending' | 'accepted' | 'expired' | 'revoked'

/** The public profile of an account, as the team API returns it. */
export interface TeamUser {
  id: number
  username: string
  nickname: string | null
  avatar: string | null
  email: string
}

export interface Team {
  id: ID
  name: string
  description: string
  avatar: string | null
  ownerId: number
  /** The signed-in user's role. */
  role: TeamRole
  memberCount: number
  projectCount: number
  createdAt: string
  updatedAt: string
}

export interface TeamCreateInput {
  name: string
  description?: string
}

export interface TeamPatch {
  name?: string
  description?: string
  /** A data URL; null removes the avatar. */
  avatar?: string | null
}

export interface TeamProjectPatch {
  title?: string
  description?: string
}

export interface TeamMember extends TeamUser {
  role: TeamRole
  joinedAt: string
}

/** The public profile shown in presence; it leaves out the email and avatar. */
export interface TeamPresenceUser {
  id: number
  username: string
  nickname: string | null
}

export interface TeamPresenceInput {
  location: string
}

/** One member currently viewing a team project. */
export interface TeamPresenceViewer extends TeamPresenceUser {
  location: string
  updatedAt: string
}

export interface TeamInvitation {
  id: ID
  workspaceId: ID
  email: string | null
  role: TeamRole
  status: InvitationStatus
  expiresAt: string
  createdAt: string
  acceptedAt: string | null
  invitedBy: TeamUser
  /** Returned once, when the invitation is a link. */
  token?: string
  url?: string
}

export interface TeamInviteInput {
  /** Empty creates an invitation link instead of sending mail. */
  email?: string
  role: TeamRole
}

export interface TeamInvitationPreview {
  workspaceId: ID
  workspaceName: string
  role: TeamRole
  invitedBy: TeamUser
  email: string | null
  status: InvitationStatus
  expiresAt: string
}

export interface TeamProject {
  id: ID
  workspaceId: ID
  title: string
  description: string
  revision: number
  createdAt: string
  updatedAt: string
  /** The member behind the latest change; null until the server records one. */
  updatedBy: TeamUser | null
  /** Set on a deleted project; the row is a tombstone. */
  deletedAt: string | null
  /** The user's effective role in the project, after any override. */
  role: TeamRole
  permissions: TeamPermission[]
}

export interface TeamShareInput {
  /** An existing local project to share; omit to create an empty project on the server. */
  projectId?: ID
  title?: string
}

export interface TeamProjectOverride {
  role: TeamProjectRole
  /** Empty means the role's default permissions. */
  permissions: TeamPermission[]
}

export interface TeamProjectMember extends TeamUser {
  workspaceRole: TeamRole
  joinedAt: string
  override: TeamProjectOverride | null
  role: TeamRole
  permissions: TeamPermission[]
}

export type TeamConflictKind = 'bothChanged' | 'readOnly'

export interface TeamConflict {
  projectId: ID
  title: string
  kind: TeamConflictKind
  serverRevision: number
  localRevision: number
  /** The member behind the team version; null when the server does not say. */
  updatedBy: TeamUser | null
  /** When the team version was last updated, as an ISO string; null when unknown. */
  serverUpdatedAt: string | null
}

export interface TeamSyncResult {
  ok: boolean
  error?: string
  pushed: number
  pulled: number
  conflicts: TeamConflict[]
  /** Team projects that became personal copies: deleted on the server, or the user left the team. */
  detachedProjectIds: ID[]
  /** Projects replaced by a pull; the renderer reloads if one is open. */
  reloadedProjectIds: ID[]
}

/** A local project linked to a team. */
export interface TeamLocalProject {
  projectId: ID
  workspaceId: ID
  revision: number
  /** The user removed the local copy; it is not downloaded again until asked for. */
  removed: boolean
  /** false when the user's role cannot upload changes. */
  writable: boolean
  updatedAt: number
}

export interface TeamLocalState {
  syncing: boolean
  lastSyncAt: number | null
  error: string | null
  conflicts: TeamConflict[]
}

export const ROLE_PERMISSIONS: Record<TeamRole, readonly TeamPermission[]> = {
  owner: [
    'workspace.update',
    'workspace.delete',
    'workspace.transfer',
    'member.manage',
    'project.create',
    'project.read',
    'project.update',
    'project.delete',
    'project.manage',
    'chapter.read',
    'chapter.create',
    'chapter.update',
    'chapter.delete',
    'character.read',
    'character.update',
    'term.read',
    'term.update',
    'branch.create',
    'branch.merge',
    'annotation.create',
    'annotation.update',
    'annotation.resolve',
    'suggestion.create',
    'suggestion.accept',
    'suggestion.reject'
  ],
  admin: [
    'workspace.update',
    'member.manage',
    'project.create',
    'project.read',
    'project.update',
    'project.delete',
    'project.manage',
    'chapter.read',
    'chapter.create',
    'chapter.update',
    'chapter.delete',
    'character.read',
    'character.update',
    'term.read',
    'term.update',
    'branch.create',
    'branch.merge',
    'annotation.create',
    'annotation.update',
    'annotation.resolve',
    'suggestion.create',
    'suggestion.accept',
    'suggestion.reject'
  ],
  writer: [
    'project.read',
    'project.update',
    'chapter.read',
    'chapter.create',
    'chapter.update',
    'chapter.delete',
    'character.read',
    'character.update',
    'term.read',
    'term.update',
    'branch.create',
    'annotation.create',
    'annotation.update',
    'annotation.resolve',
    'suggestion.create',
    'suggestion.accept',
    'suggestion.reject'
  ],
  reviewer: [
    'project.read',
    'chapter.read',
    'character.read',
    'term.read',
    'annotation.create',
    'annotation.update',
    'suggestion.create'
  ]
}

/** Mirrors the server's role table, for showing only what the user may do. */
export function roleAllows(role: TeamRole, perm: TeamPermission): boolean {
  return ROLE_PERMISSIONS[role].includes(perm)
}

/** Permission points an Owner or Admin may grant or withhold on one project. */
export const PROJECT_PERMISSIONS: readonly TeamPermission[] = [
  'project.read',
  'project.update',
  'chapter.read',
  'chapter.create',
  'chapter.update',
  'chapter.delete',
  'character.read',
  'character.update',
  'term.read',
  'term.update',
  'branch.create',
  'branch.merge',
  'annotation.create',
  'annotation.update',
  'annotation.resolve',
  'suggestion.create',
  'suggestion.accept',
  'suggestion.reject'
]

/** The nickname, falling back to the username while no nickname is set. */
export function teamName(user: TeamUser): string {
  return user.nickname || user.username
}

/** Pulls the token out of an invitation link; a bare code passes through. */
export function invitationToken(input: string): string {
  const value = input.trim()
  if (!/^https?:\/\//i.test(value)) return value
  try {
    return new URL(value).searchParams.get('token') ?? ''
  } catch {
    return ''
  }
}
