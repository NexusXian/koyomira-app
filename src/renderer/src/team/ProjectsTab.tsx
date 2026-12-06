import { useEffect, useState } from 'react'
import { Download, FilePlus2, FolderInput, Trash2, TriangleAlert, Users } from 'lucide-react'
import type { ID } from '../../../shared/types'
import { roleAllows, teamName, type Team } from '../../../shared/team'
import { useCloud } from '../stores/cloud'
import { useNav } from '../stores/nav'
import { askText } from '../stores/prompt'
import { useSettings, useT } from '../stores/settings'
import { useTeam } from '../stores/team'
import { useWorkspace } from '../stores/workspace'
import { formatTime } from './helpers'
import { RoleBadge } from './RoleBadge'

/** The team's projects: open one, share a local project, settle conflicts, manage access. */
export function ProjectsTab({
  team,
  onMembers
}: {
  team: Team
  onMembers(projectId: ID): void
}): React.JSX.Element {
  const t = useT()
  const language = useSettings((s) => s.settings.language)
  const projects = useTeam((s) => s.projects)
  const local = useTeam((s) => s.local)
  const status = useTeam((s) => s.status)
  const busy = useTeam((s) => s.busy)
  const error = useTeam((s) => s.error)
  const clearError = useTeam((s) => s.clearError)
  const loadProjects = useTeam((s) => s.loadProjects)
  const shareProject = useTeam((s) => s.shareProject)
  const removeProject = useTeam((s) => s.removeProject)
  const resolve = useTeam((s) => s.resolve)
  const download = useTeam((s) => s.download)
  const openProject = useWorkspace((s) => s.openProject)
  const allProjects = useWorkspace((s) => s.projects)
  const user = useCloud((s) => s.status.user)
  const [shareId, setShareId] = useState<ID | ''>('')
  const [notice, setNotice] = useState<string | null>(null)

  useEffect(() => {
    void loadProjects(team.id)
  }, [team.id, loadProjects])

  const canCreate = roleAllows(team.role, 'project.create')
  const linked = new Set(local.map((item) => item.projectId))
  const personal = allProjects.filter((project) => !linked.has(project.id))
  const localByProject = new Map(local.map((item) => [item.projectId, item]))
  const live = projects.filter((project) => !project.deletedAt)
  const conflicts = status.conflicts.filter((conflict) =>
    live.some((project) => project.id === conflict.projectId)
  )

  const createProject = async (): Promise<void> => {
    clearError()
    setNotice(null)
    const title = await askText(t('team.newProjectPrompt'))
    if (!title) return
    const project = await shareProject(team.id, { title })
    if (project) setNotice(t('team.projectCreated', { name: project.title }))
  }

  const share = async (): Promise<void> => {
    clearError()
    setNotice(null)
    if (!shareId) return
    const project = await shareProject(team.id, { projectId: shareId })
    if (project) {
      setShareId('')
      setNotice(t('team.projectShared', { name: project.title }))
    }
  }

  const open = (projectId: ID): void => {
    void openProject(projectId).then(() => useNav.getState().setPage('script'))
  }

  const settle = async (projectId: ID, resolution: 'server' | 'copy'): Promise<void> => {
    clearError()
    const result = await resolve(projectId, resolution)
    if (result.ok) {
      setNotice(t(resolution === 'copy' ? 'team.conflict.keptCopy' : 'team.conflict.usedServer'))
      void loadProjects(team.id)
    }
  }

  const remove = async (projectId: ID, name: string): Promise<void> => {
    if (!window.confirm(t('team.confirmDeleteProject', { name }))) return
    clearError()
    if (await removeProject(projectId)) {
      setNotice(t('team.projectDeleted', { name }))
      void loadProjects(team.id)
    }
  }

  const redownload = async (projectId: ID): Promise<void> => {
    clearError()
    if (await download(projectId)) {
      setNotice(t('team.projectDownloaded'))
      void loadProjects(team.id)
    }
  }

  return (
    <section className="team-tab">
      {canCreate && (
        <div className="team-toolbar">
          <button className="primary" disabled={busy} onClick={() => void createProject()}>
            <FilePlus2 />
            {t('team.newProject')}
          </button>
          <div className="cloud-inline team-share">
            <select value={shareId} onChange={(e) => setShareId(e.target.value as ID | '')}>
              <option value="">{t('team.sharePick')}</option>
              {personal.map((project) => (
                <option key={project.id} value={project.id}>
                  {project.title}
                </option>
              ))}
            </select>
            <button disabled={busy || !shareId} onClick={() => void share()}>
              <FolderInput />
              {t('team.shareProject')}
            </button>
          </div>
        </div>
      )}

      {(error || notice) && (
        <p className={error ? 'backup-error' : 'muted'} role={error ? 'alert' : 'status'}>
          {error ?? notice}
        </p>
      )}

      {conflicts.length > 0 && (
        <div className="cloud-conflicts">
          <span className="settings-label">
            <TriangleAlert />
            {t('team.conflicts')}
          </span>
          <ul>
            {conflicts.map((conflict) => (
              <li key={conflict.projectId} className="cloud-conflict">
                <span className="cloud-conflict-text">
                  <strong>{conflict.title}</strong>
                  <small>
                    {t(
                      conflict.kind === 'readOnly'
                        ? 'team.conflict.readOnly'
                        : 'team.conflict.bothChanged'
                    )}
                  </small>
                  {conflict.kind === 'bothChanged' && conflict.updatedBy && (
                    <small>
                      {t(
                        conflict.updatedBy.id === user?.id
                          ? 'team.conflict.changedBySelf'
                          : 'team.conflict.changedBy',
                        {
                          name: teamName(conflict.updatedBy),
                          time: formatTime(language, conflict.serverUpdatedAt)
                        }
                      )}
                    </small>
                  )}
                </span>
                <div className="row-actions">
                  <button disabled={busy} onClick={() => void settle(conflict.projectId, 'server')}>
                    {t('team.conflict.useServer')}
                  </button>
                  <button disabled={busy} onClick={() => void settle(conflict.projectId, 'copy')}>
                    {t('team.conflict.keepCopy')}
                  </button>
                </div>
              </li>
            ))}
          </ul>
        </div>
      )}

      {live.length === 0 ? (
        <p className="muted">{t('team.noProjects')}</p>
      ) : (
        <ul className="branch-list team-projects">
          {live.map((project) => {
            const copy = localByProject.get(project.id)
            const mayManage = project.permissions.includes('project.manage')
            const mayDelete = project.permissions.includes('project.delete')
            const editor = project.updatedBy
            const updated = editor
              ? t('team.updatedBy', {
                  time: formatTime(language, project.updatedAt),
                  name: editor.id === user?.id ? t('team.you') : teamName(editor)
                })
              : t('team.updatedAt', { time: formatTime(language, project.updatedAt) })
            return (
              <li key={project.id} className="branch-card team-project">
                <div className="branch-card-top">
                  <div className="branch-card-title">
                    <h4>{project.title}</h4>
                    <RoleBadge role={project.role} />
                    {copy?.removed && <span className="badge">{t('team.removedLocally')}</span>}
                    {copy && !copy.writable && !copy.removed && (
                      <span className="badge">{t('team.readOnly')}</span>
                    )}
                  </div>
                  <span className="row-actions">
                    {copy?.removed ? (
                      <button disabled={busy} onClick={() => void redownload(project.id)}>
                        <Download />
                        {t('team.downloadAgain')}
                      </button>
                    ) : (
                      <button className="primary" onClick={() => open(project.id)}>
                        {t('team.openProject')}
                      </button>
                    )}
                    {mayManage && (
                      <button onClick={() => onMembers(project.id)}>
                        <Users />
                        {t('team.projectMembers')}
                      </button>
                    )}
                    {mayDelete && (
                      <button
                        className="danger"
                        disabled={busy}
                        onClick={() => void remove(project.id, project.title)}
                      >
                        <Trash2 />
                        {t('common.delete')}
                      </button>
                    )}
                  </span>
                </div>
                {project.description && <p className="branch-description">{project.description}</p>}
                <p className="branch-meta">
                  <span>{t('team.revision', { n: project.revision })}</span>
                  <span>{updated}</span>
                </p>
              </li>
            )
          })}
        </ul>
      )}
    </section>
  )
}
