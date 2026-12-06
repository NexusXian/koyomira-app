import type {
  Team,
  TeamInvitation,
  TeamInvitationPreview,
  TeamInviteInput,
  TeamMember,
  TeamPatch,
  TeamPresenceViewer,
  TeamProject,
  TeamProjectMember,
  TeamProjectPatch,
  TeamProjectOverride,
  TeamRole,
  TeamUser
} from '../../shared/team'
import { send } from '../cloud/client'

/* The team API speaks snake_case; these wire types mirror it and are mapped below. */

interface WireUser {
  id: number
  username: string
  nickname: string | null
  avatar: string | null
  email: string
}

interface WireWorkspace {
  id: string
  name: string
  description: string
  avatar: string | null
  owner_id: number
  role: TeamRole
  member_count: number
  project_count: number
  created_at: string
  updated_at: string
}

interface WireMember extends WireUser {
  role: TeamRole
  joined_at: string
}

interface WireInvitation {
  id: string
  workspace_id: string
  email: string | null
  role: TeamRole
  status: TeamInvitation['status']
  expires_at: string
  created_at: string
  accepted_at: string | null
  invited_by: WireUser
  token?: string
  url?: string
}

interface WirePreview {
  workspace_id: string
  workspace_name: string
  role: TeamRole
  invited_by: WireUser
  email: string | null
  status: TeamInvitation['status']
  expires_at: string
}

interface WireProject {
  project_id: string
  workspace_id: string
  title: string
  description: string
  revision: number
  created_at: string
  updated_at: string
  updated_by: WireUser | null
  deleted_at: string | null
  role: TeamRole
  permissions: TeamProject['permissions']
}

export interface WireDocument {
  project_id: string
  title: string
  revision: number
  format_version: number
  updated_at: string
  document: unknown
}

interface WireProjectMember extends WireMember {
  workspace_role: TeamRole
  override: { role: TeamProjectOverride['role']; permissions: TeamProject['permissions'] } | null
  permissions: TeamProject['permissions']
}

interface WirePresenceViewer {
  id: number
  username: string
  nickname: string | null
  location: string
  updated_at: string
}

function toUser(user: WireUser): TeamUser {
  return {
    id: user.id,
    username: user.username,
    nickname: user.nickname,
    avatar: user.avatar,
    email: user.email
  }
}

function toTeam(workspace: WireWorkspace): Team {
  return {
    id: workspace.id,
    name: workspace.name,
    description: workspace.description,
    avatar: workspace.avatar,
    ownerId: workspace.owner_id,
    role: workspace.role,
    memberCount: workspace.member_count,
    projectCount: workspace.project_count,
    createdAt: workspace.created_at,
    updatedAt: workspace.updated_at
  }
}

function toInvitation(invitation: WireInvitation): TeamInvitation {
  return {
    id: invitation.id,
    workspaceId: invitation.workspace_id,
    email: invitation.email,
    role: invitation.role,
    status: invitation.status,
    expiresAt: invitation.expires_at,
    createdAt: invitation.created_at,
    acceptedAt: invitation.accepted_at,
    invitedBy: toUser(invitation.invited_by),
    token: invitation.token,
    url: invitation.url
  }
}

function toPreview(preview: WirePreview): TeamInvitationPreview {
  return {
    workspaceId: preview.workspace_id,
    workspaceName: preview.workspace_name,
    role: preview.role,
    invitedBy: toUser(preview.invited_by),
    email: preview.email,
    status: preview.status,
    expiresAt: preview.expires_at
  }
}

function toProject(project: WireProject): TeamProject {
  return {
    id: project.project_id,
    workspaceId: project.workspace_id,
    title: project.title,
    description: project.description,
    revision: project.revision,
    createdAt: project.created_at,
    updatedAt: project.updated_at,
    updatedBy: project.updated_by ? toUser(project.updated_by) : null,
    deletedAt: project.deleted_at,
    role: project.role,
    permissions: project.permissions
  }
}

function toMember(member: WireMember): TeamMember {
  return { ...toUser(member), role: member.role, joinedAt: member.joined_at }
}

function toProjectMember(member: WireProjectMember): TeamProjectMember {
  return {
    ...toMember(member),
    workspaceRole: member.workspace_role,
    override: member.override,
    role: member.role,
    permissions: member.permissions
  }
}

const MIRA = '/mira'
const path = (value: string): string => encodeURIComponent(value)
const get = <T>(url: string): Promise<T> => send<T>(url, { method: 'GET' })

export async function listWorkspaces(): Promise<Team[]> {
  const data = await get<{ workspaces: WireWorkspace[] }>(`${MIRA}/workspaces`)
  return data.workspaces.map(toTeam)
}

export async function getWorkspace(id: string): Promise<Team> {
  return toTeam(await get<WireWorkspace>(`${MIRA}/workspaces/${path(id)}`))
}

export async function createWorkspace(input: {
  name: string
  description?: string
}): Promise<Team> {
  return toTeam(
    await send<WireWorkspace>(`${MIRA}/workspaces`, {
      method: 'POST',
      body: JSON.stringify(input)
    })
  )
}

export async function updateWorkspace(id: string, patch: TeamPatch): Promise<Team> {
  const body = patch.avatar === null ? { ...patch, avatar: '' } : patch
  return toTeam(
    await send<WireWorkspace>(`${MIRA}/workspaces/${path(id)}`, {
      method: 'PATCH',
      body: JSON.stringify(body)
    })
  )
}

export function deleteWorkspace(id: string): Promise<void> {
  return send<void>(`${MIRA}/workspaces/${path(id)}`, { method: 'DELETE' })
}

export async function transferWorkspace(id: string, userId: number): Promise<Team> {
  return toTeam(
    await send<WireWorkspace>(`${MIRA}/workspaces/${path(id)}/transfer`, {
      method: 'POST',
      body: JSON.stringify({ user_id: userId })
    })
  )
}

export function leaveWorkspace(id: string): Promise<void> {
  return send<void>(`${MIRA}/workspaces/${path(id)}/leave`, { method: 'POST' })
}

export async function listMembers(id: string): Promise<TeamMember[]> {
  const data = await get<{ members: WireMember[] }>(`${MIRA}/workspaces/${path(id)}/members`)
  return data.members.map(toMember)
}

export function updateMember(id: string, userId: number, role: TeamRole): Promise<void> {
  return send<void>(`${MIRA}/workspaces/${path(id)}/members/${userId}`, {
    method: 'PATCH',
    body: JSON.stringify({ role })
  })
}

export function removeMember(id: string, userId: number): Promise<void> {
  return send<void>(`${MIRA}/workspaces/${path(id)}/members/${userId}`, { method: 'DELETE' })
}

export async function createInvitation(
  id: string,
  input: TeamInviteInput
): Promise<TeamInvitation> {
  return toInvitation(
    await send<WireInvitation>(`${MIRA}/workspaces/${path(id)}/invitations`, {
      method: 'POST',
      body: JSON.stringify({ email: input.email ?? '', role: input.role })
    })
  )
}

export async function listInvitations(id: string): Promise<TeamInvitation[]> {
  const data = await get<{ invitations: WireInvitation[] }>(
    `${MIRA}/workspaces/${path(id)}/invitations`
  )
  return data.invitations.map(toInvitation)
}

export function revokeInvitation(id: string, invitationId: string): Promise<void> {
  return send<void>(`${MIRA}/workspaces/${path(id)}/invitations/${path(invitationId)}`, {
    method: 'DELETE'
  })
}

/** The token may be an invitation code or a whole invitation link. */
export async function previewInvitation(token: string): Promise<TeamInvitationPreview> {
  return toPreview(await get<WirePreview>(`${MIRA}/invitations/${path(token)}`))
}

export async function acceptInvitation(token: string): Promise<Team> {
  return toTeam(
    await send<WireWorkspace>(`${MIRA}/invitations/${path(token)}/accept`, { method: 'POST' })
  )
}

export async function listProjects(id: string): Promise<TeamProject[]> {
  const data = await get<{ projects: WireProject[] }>(`${MIRA}/workspaces/${path(id)}/projects`)
  return data.projects.map(toProject)
}

export async function getProject(projectId: string): Promise<TeamProject> {
  return toProject(await get<WireProject>(`${MIRA}/projects/${path(projectId)}`))
}

export async function createProject(
  workspaceId: string,
  input: { projectId: string; description?: string; document: unknown }
): Promise<TeamProject> {
  return toProject(
    await send<WireProject>(`${MIRA}/workspaces/${path(workspaceId)}/projects`, {
      method: 'POST',
      body: JSON.stringify({
        project_id: input.projectId,
        description: input.description ?? '',
        document: input.document
      })
    })
  )
}

export async function updateProject(
  projectId: string,
  patch: TeamProjectPatch
): Promise<TeamProject> {
  return toProject(
    await send<WireProject>(`${MIRA}/projects/${path(projectId)}`, {
      method: 'PATCH',
      body: JSON.stringify(patch)
    })
  )
}

export function deleteProject(projectId: string): Promise<void> {
  return send<void>(`${MIRA}/projects/${path(projectId)}`, { method: 'DELETE' })
}

export function pullDocument(projectId: string): Promise<WireDocument> {
  return get<WireDocument>(`${MIRA}/projects/${path(projectId)}/document`)
}

export function pushDocument(
  projectId: string,
  baseRevision: number,
  document: unknown
): Promise<{ revision: number }> {
  return send<{ revision: number }>(`${MIRA}/projects/${path(projectId)}/document`, {
    method: 'PUT',
    body: JSON.stringify({ base_revision: baseRevision, document })
  })
}

/** The member behind the team version in a conflict response; older servers send none. */
export function conflictEditor(data: unknown): TeamUser | null {
  if (!data || typeof data !== 'object') return null
  const user = (data as { updated_by?: unknown }).updated_by
  if (!user || typeof user !== 'object' || typeof (user as WireUser).id !== 'number') return null
  return toUser(user as WireUser)
}

/** When the team version in a conflict response was last updated, as an ISO string. */
export function conflictUpdatedAt(data: unknown): string | null {
  if (!data || typeof data !== 'object') return null
  const at = (data as { updated_at?: unknown }).updated_at
  return typeof at === 'string' ? at : null
}

export async function listProjectMembers(projectId: string): Promise<TeamProjectMember[]> {
  const data = await get<{ members: WireProjectMember[] }>(
    `${MIRA}/projects/${path(projectId)}/members`
  )
  return data.members.map(toProjectMember)
}

export async function setProjectMember(
  projectId: string,
  userId: number,
  input: TeamProjectOverride
): Promise<TeamProjectOverride> {
  return send<TeamProjectOverride>(`${MIRA}/projects/${path(projectId)}/members/${userId}`, {
    method: 'PUT',
    body: JSON.stringify(input)
  })
}

export function resetProjectMember(projectId: string, userId: number): Promise<void> {
  return send<void>(`${MIRA}/projects/${path(projectId)}/members/${userId}`, { method: 'DELETE' })
}

function toPresenceViewer(viewer: WirePresenceViewer): TeamPresenceViewer {
  return {
    id: viewer.id,
    username: viewer.username,
    nickname: viewer.nickname,
    location: viewer.location,
    updatedAt: viewer.updated_at
  }
}

/** Records the reader's location and returns everyone reading the project. */
export async function heartbeatPresence(
  projectId: string,
  location: string
): Promise<TeamPresenceViewer[]> {
  const data = await send<{ viewers: WirePresenceViewer[] }>(
    `${MIRA}/projects/${path(projectId)}/presence`,
    { method: 'PUT', body: JSON.stringify({ location }) }
  )
  return data.viewers.map(toPresenceViewer)
}

export function leavePresence(projectId: string): Promise<void> {
  return send<void>(`${MIRA}/projects/${path(projectId)}/presence`, { method: 'DELETE' })
}
