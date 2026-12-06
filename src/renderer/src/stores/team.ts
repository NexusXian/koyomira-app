import { create } from 'zustand'
import type { ID } from '../../../shared/types'
import type {
  Team,
  TeamCreateInput,
  TeamInvitation,
  TeamInvitationPreview,
  TeamInviteInput,
  TeamLocalProject,
  TeamLocalState,
  TeamMember,
  TeamPatch,
  TeamProject,
  TeamProjectMember,
  TeamProjectOverride,
  TeamProjectPatch,
  TeamRole,
  TeamShareInput,
  TeamSyncResult
} from '../../../shared/team'
import { useWorkspace } from './workspace'

const SCOPE_KEY = 'koyomira.team.scope'

const DEFAULT_STATUS: TeamLocalState = {
  syncing: false,
  lastSyncAt: null,
  error: null,
  conflicts: []
}

interface TeamState {
  workspaces: Team[]
  /** null is the personal space; otherwise the team shown in the sidebar. */
  scope: ID | null
  local: TeamLocalProject[]
  status: TeamLocalState
  busy: boolean
  error: string | null
  members: TeamMember[]
  invitations: TeamInvitation[]
  projects: TeamProject[]
  projectMembers: TeamProjectMember[]

  load(): Promise<void>
  setScope(scope: ID | null): void
  clearError(): void

  create(input: TeamCreateInput): Promise<Team | null>
  update(id: ID, patch: TeamPatch): Promise<boolean>
  remove(id: ID): Promise<boolean>
  transfer(id: ID, userId: number): Promise<boolean>
  leave(id: ID): Promise<boolean>
  loadMembers(id: ID): Promise<void>
  updateMember(id: ID, userId: number, role: TeamRole): Promise<boolean>
  removeMember(id: ID, userId: number): Promise<boolean>
  invite(id: ID, input: TeamInviteInput): Promise<TeamInvitation | null>
  loadInvitations(id: ID): Promise<void>
  revokeInvitation(id: ID, invitationId: ID): Promise<boolean>
  previewInvitation(token: string): Promise<TeamInvitationPreview | null>
  acceptInvitation(token: string): Promise<Team | null>
  loadProjects(id: ID): Promise<void>
  shareProject(id: ID, input: TeamShareInput): Promise<TeamProject | null>
  updateProject(projectId: ID, patch: TeamProjectPatch): Promise<boolean>
  removeProject(projectId: ID): Promise<boolean>
  loadProjectMembers(projectId: ID): Promise<void>
  setProjectMember(projectId: ID, userId: number, input: TeamProjectOverride): Promise<boolean>
  resetProjectMember(projectId: ID, userId: number): Promise<boolean>

  sync(): Promise<TeamSyncResult>
  resolve(projectId: ID, resolution: 'server' | 'copy'): Promise<TeamSyncResult>
  download(projectId: ID): Promise<boolean>
  forget(projectId: ID): Promise<void>
}

/** Strips the IPC prefix Electron adds to errors thrown in the main process. */
export function describeError(err: unknown): string {
  const raw = err instanceof Error ? err.message : String(err)
  return raw.replace(/^Error invoking remote method '[^']+':\s*(?:Error:\s*)?/, '')
}

function storedScope(): ID | null {
  try {
    const value = localStorage.getItem(SCOPE_KEY)
    return value && value !== 'personal' ? value : null
  } catch {
    return null
  }
}

function persistScope(scope: ID | null): void {
  try {
    if (scope) localStorage.setItem(SCOPE_KEY, scope)
    else localStorage.setItem(SCOPE_KEY, 'personal')
  } catch {
    // Storage is optional; the scope then lasts for the session.
  }
}

/** Reloads the open project after a pull replaced or removed it. */
function afterSync(result: TeamSyncResult): void {
  const active = useWorkspace.getState().activeProjectId
  if (active && result.reloadedProjectIds.includes(active)) {
    window.location.reload()
    return
  }
  void useWorkspace.getState().loadProjects()
}

export const useTeam = create<TeamState>((set, get) => {
  const fail = (err: unknown): void => set({ error: describeError(err) })

  /** Runs an action; a failure becomes an error message and a null result. */
  const guarded = async <T>(fn: () => Promise<T>): Promise<T | null> => {
    try {
      return await fn()
    } catch (err) {
      fail(err)
      return null
    }
  }

  const refreshLocal = async (): Promise<void> => {
    const [local, status] = await Promise.all([
      window.api.team.localProjects(),
      window.api.team.localState()
    ])
    set({ local, status })
  }

  const currentTeam = (): Team | undefined =>
    get().workspaces.find((team) => team.id === get().scope)

  const refreshTeam = async (): Promise<void> => {
    const workspaces = await window.api.team.list()
    const scope = get().scope
    set({ workspaces, scope: scope && workspaces.some((team) => team.id === scope) ? scope : null })
  }

  return {
    workspaces: [],
    scope: storedScope(),
    local: [],
    status: DEFAULT_STATUS,
    busy: false,
    error: null,
    members: [],
    invitations: [],
    projects: [],
    projectMembers: [],

    load: async () => {
      await guarded(() => Promise.all([refreshTeam(), refreshLocal()])).then(() => {})
    },

    setScope: (scope) => {
      const active = useWorkspace.getState().activeProjectId
      if (active) {
        const link = get().local.find((item) => item.projectId === active)
        if (scope ? link?.workspaceId !== scope : Boolean(link)) {
          void useWorkspace.getState().closeProject(active)
        }
      }
      persistScope(scope)
      set({ scope, error: null })
    },

    clearError: () => set({ error: null }),

    create: (input) =>
      guarded(async () => {
        set({ busy: true })
        try {
          const team = await window.api.team.create(input)
          set((s) => ({ workspaces: [...s.workspaces, team], scope: team.id }))
          persistScope(team.id)
          return team
        } finally {
          set({ busy: false })
        }
      }),

    update: async (id, patch) =>
      Boolean(
        await guarded(async () => {
          const team = await window.api.team.update(id, patch)
          set((s) => ({
            workspaces: s.workspaces.map((item) => (item.id === id ? team : item))
          }))
          return team
        })
      ),

    remove: async (id) =>
      Boolean(
        await guarded(async () => {
          set({ busy: true })
          try {
            await window.api.team.remove(id)
            const scope = get().scope === id ? null : get().scope
            persistScope(scope)
            set((s) => ({
              workspaces: s.workspaces.filter((item) => item.id !== id),
              scope,
              local: s.local.filter((item) => item.workspaceId !== id)
            }))
            return true
          } finally {
            set({ busy: false })
          }
        })
      ),

    transfer: async (id, userId) =>
      Boolean(
        await guarded(async () => {
          const team = await window.api.team.transfer(id, userId)
          set((s) => ({ workspaces: s.workspaces.map((item) => (item.id === id ? team : item)) }))
          return team
        })
      ),

    leave: async (id) => {
      const left = await guarded(async () => {
        set({ busy: true })
        try {
          await window.api.team.leave(id)
          return true
        } finally {
          set({ busy: false })
        }
      })
      if (!left) return false
      const scope = get().scope === id ? null : get().scope
      persistScope(scope)
      set((s) => ({
        workspaces: s.workspaces.filter((item) => item.id !== id),
        scope,
        local: s.local.filter((item) => item.workspaceId !== id)
      }))
      await refreshLocal()
      void useWorkspace.getState().loadProjects()
      return true
    },

    loadMembers: (id) =>
      guarded(async () => set({ members: await window.api.team.members(id) })).then(() => {}),

    updateMember: async (id, userId, role) =>
      Boolean(
        await guarded(async () => {
          await window.api.team.updateMember(id, userId, role)
          set((s) => ({
            members: s.members.map((member) =>
              member.id === userId ? { ...member, role } : member
            )
          }))
          return true
        })
      ),

    removeMember: async (id, userId) =>
      Boolean(
        await guarded(async () => {
          await window.api.team.removeMember(id, userId)
          set((s) => ({ members: s.members.filter((member) => member.id !== userId) }))
          return true
        })
      ),

    invite: (id, input) =>
      guarded(async () => {
        set({ busy: true })
        try {
          return await window.api.team.invite(id, input)
        } finally {
          set({ busy: false })
        }
      }),

    loadInvitations: (id) =>
      guarded(async () => set({ invitations: await window.api.team.invitations(id) })).then(
        () => {}
      ),

    revokeInvitation: async (id, invitationId) =>
      Boolean(
        await guarded(async () => {
          await window.api.team.revokeInvitation(id, invitationId)
          await get().loadInvitations(id)
          return true
        })
      ),

    previewInvitation: (token) => guarded(() => window.api.team.previewInvitation(token)),

    acceptInvitation: (token) =>
      guarded(async () => {
        set({ busy: true })
        try {
          const team = await window.api.team.acceptInvitation(token)
          set((s) => ({
            workspaces: s.workspaces.some((item) => item.id === team.id)
              ? s.workspaces.map((item) => (item.id === team.id ? team : item))
              : [...s.workspaces, team],
            scope: team.id
          }))
          persistScope(team.id)
          return team
        } finally {
          set({ busy: false })
        }
      }),

    loadProjects: (id) =>
      guarded(async () => set({ projects: await window.api.team.projects(id) })).then(() => {}),

    shareProject: (id, input) =>
      guarded(async () => {
        set({ busy: true })
        try {
          const project = await window.api.team.shareProject(id, input)
          await get().loadProjects(id)
          await refreshLocal()
          void useWorkspace.getState().loadProjects()
          return project
        } finally {
          set({ busy: false })
        }
      }),

    updateProject: async (projectId, patch) =>
      Boolean(
        await guarded(async () => {
          const project = await window.api.team.updateProject(projectId, patch)
          set((s) => ({
            projects: s.projects.map((item) => (item.id === projectId ? project : item))
          }))
          return project
        })
      ),

    removeProject: async (projectId) =>
      Boolean(
        await guarded(async () => {
          set({ busy: true })
          try {
            await window.api.team.removeProject(projectId)
            await useWorkspace.getState().closeProject(projectId)
            set((s) => ({ projects: s.projects.filter((item) => item.id !== projectId) }))
            await refreshLocal()
            void useWorkspace.getState().loadProjects()
            return true
          } finally {
            set({ busy: false })
          }
        })
      ),

    loadProjectMembers: (projectId) =>
      guarded(async () =>
        set({ projectMembers: await window.api.team.projectMembers(projectId) })
      ).then(() => {}),

    setProjectMember: async (projectId, userId, input) =>
      Boolean(
        await guarded(async () => {
          await window.api.team.setProjectMember(projectId, userId, input)
          await get().loadProjectMembers(projectId)
          const workspaceId = currentTeam()?.id
          if (workspaceId) await get().loadProjects(workspaceId)
          return true
        })
      ),

    resetProjectMember: async (projectId, userId) =>
      Boolean(
        await guarded(async () => {
          await window.api.team.resetProjectMember(projectId, userId)
          await get().loadProjectMembers(projectId)
          const workspaceId = currentTeam()?.id
          if (workspaceId) await get().loadProjects(workspaceId)
          return true
        })
      ),

    sync: async () => {
      set({ busy: true, error: null })
      try {
        await useWorkspace.getState().flush()
        const result = await window.api.team.sync()
        if (result.ok) afterSync(result)
        await refreshLocal()
        return result
      } catch (err) {
        const message = describeError(err)
        set({ error: message })
        return {
          ok: false,
          error: message,
          pushed: 0,
          pulled: 0,
          conflicts: [],
          detachedProjectIds: [],
          reloadedProjectIds: []
        }
      } finally {
        set({ busy: false })
      }
    },

    resolve: async (projectId, resolution) => {
      set({ busy: true, error: null })
      try {
        await useWorkspace.getState().flush()
        const result = await window.api.team.resolve(projectId, resolution)
        if (result.ok) afterSync(result)
        await refreshLocal()
        return result
      } catch (err) {
        const message = describeError(err)
        set({ error: message })
        return {
          ok: false,
          error: message,
          pushed: 0,
          pulled: 0,
          conflicts: [],
          detachedProjectIds: [],
          reloadedProjectIds: []
        }
      } finally {
        set({ busy: false })
      }
    },

    download: async (projectId) => {
      const done = await guarded(async () => {
        await useWorkspace.getState().flush()
        const result = await window.api.team.download(projectId)
        if (result.error) throw new Error(result.error)
        return true
      })
      if (done) {
        await refreshLocal()
        void useWorkspace.getState().loadProjects()
      }
      return Boolean(done)
    },

    forget: async (projectId) => {
      await guarded(async () => {
        await useWorkspace.getState().flush()
        await window.api.team.forget(projectId)
        await useWorkspace.getState().closeProject(projectId)
        await refreshLocal()
      })
    }
  }
})

/** The team shown in the sidebar, if any. */
export function useScopeTeam(): Team | undefined {
  const scope = useTeam((s) => s.scope)
  return useTeam((s) => s.workspaces.find((team) => team.id === scope))
}
