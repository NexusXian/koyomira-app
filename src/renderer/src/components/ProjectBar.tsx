import { useMemo } from 'react'
import {
  BookOpen,
  Download,
  Ellipsis,
  FilePlus2,
  FolderInput,
  Pencil,
  Plus,
  Trash2,
  Users
} from 'lucide-react'
import type { ID } from '../../../shared/types'
import { useNav } from '../stores/nav'
import { askText } from '../stores/prompt'
import { useT } from '../stores/settings'
import { useTeam } from '../stores/team'
import { promptNewProject, useWorkspace } from '../stores/workspace'
import { MenuButton } from './Menu'

/** The project list of the current scope: the personal space, or one team's projects. */
export function ProjectBar({ onOpen }: { onOpen(): void }): React.JSX.Element {
  const t = useT()
  const projects = useWorkspace((s) => s.projects)
  const activeProjectId = useWorkspace((s) => s.activeProjectId)
  const openProject = useWorkspace((s) => s.openProject)
  const renameProject = useWorkspace((s) => s.renameProject)
  const removeProject = useWorkspace((s) => s.removeProject)
  const importProject = useWorkspace((s) => s.importProject)
  const exportProject = useWorkspace((s) => s.exportProject)
  const scope = useTeam((s) => s.scope)
  const local = useTeam((s) => s.local)
  const team = useTeam((s) => s.workspaces.find((item) => item.id === scope))
  const forget = useTeam((s) => s.forget)

  const teamByProject = useMemo(() => new Map(local.map((item) => [item.projectId, item])), [local])
  const scoped = useMemo(
    () =>
      scope
        ? projects.filter((project) => teamByProject.get(project.id)?.workspaceId === scope)
        : projects.filter((project) => !teamByProject.has(project.id)),
    [projects, scope, teamByProject]
  )
  const inTeam = Boolean(scope && team)

  const remove = async (project: ID, title: string): Promise<void> => {
    if (teamByProject.has(project)) {
      if (window.confirm(t('team.confirmForget', { name: title }))) await forget(project)
      return
    }
    if (window.confirm(t('project.confirmDelete', { name: title }))) void removeProject(project)
  }

  return (
    <section className="side-section" data-tour="project-bar">
      <div className="side-heading">
        <span>{t(inTeam ? 'team.projectsHeading' : 'project.heading')}</span>
        {inTeam ? (
          <MenuButton
            className="icon-btn add-btn"
            title={t('project.add')}
            align="end"
            items={[
              {
                key: 'share',
                label: t('team.shareProject'),
                description: t('team.shareFromSidebar'),
                icon: <FolderInput />,
                onSelect: () => useNav.getState().setPage('team')
              }
            ]}
          >
            <Plus />
          </MenuButton>
        ) : (
          <MenuButton
            className="icon-btn add-btn"
            title={t('project.add')}
            align="end"
            items={[
              {
                key: 'new',
                label: t('project.new'),
                description: t('project.newDesc'),
                icon: <FilePlus2 />,
                onSelect: async () => (await promptNewProject()) && onOpen()
              },
              {
                key: 'import',
                label: t('project.import'),
                description: t('project.importDesc'),
                icon: <FolderInput />,
                onSelect: async () => (await importProject()) && onOpen()
              }
            ]}
          >
            <Plus />
          </MenuButton>
        )}
      </div>
      {scoped.length === 0 && (
        <p className="muted">{t(inTeam ? 'team.noLocalProjects' : 'project.empty')}</p>
      )}
      <ul className="side-list">
        {scoped.map((p) => {
          const link = teamByProject.get(p.id)
          const Icon = link ? Users : BookOpen
          return (
            <li key={p.id} className={`side-item ${p.id === activeProjectId ? 'active' : ''}`}>
              <button
                className="side-item-title"
                onClick={() => {
                  onOpen()
                  void openProject(p.id)
                }}
              >
                <span className="project-icon">
                  <Icon />
                </span>
                <span className="side-item-text">{p.title}</span>
                {link && !link.writable && <span className="badge">{t('team.readOnly')}</span>}
              </button>
              <MenuButton
                className="icon-btn row-more"
                title={t('project.more')}
                align="end"
                items={[
                  {
                    key: 'rename',
                    label: t('common.rename'),
                    icon: <Pencil />,
                    onSelect: async () => {
                      const title = await askText(t('project.namePrompt'), p.title)
                      if (title) await renameProject(p.id, title)
                    }
                  },
                  {
                    key: 'export',
                    label: t('project.export'),
                    icon: <Download />,
                    onSelect: () => exportProject(p.id)
                  },
                  link
                    ? {
                        key: 'forget',
                        label: t('team.forget'),
                        icon: <Trash2 />,
                        danger: true,
                        onSelect: () => void remove(p.id, p.title)
                      }
                    : {
                        key: 'delete',
                        label: t('common.delete'),
                        icon: <Trash2 />,
                        danger: true,
                        onSelect: () => void remove(p.id, p.title)
                      }
                ]}
              >
                <Ellipsis />
              </MenuButton>
            </li>
          )
        })}
      </ul>
    </section>
  )
}
