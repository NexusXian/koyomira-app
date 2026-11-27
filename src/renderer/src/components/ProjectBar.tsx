import { promptNewProject, useWorkspace } from '../stores/workspace'
import { askText } from '../stores/prompt'
import { useT } from '../stores/settings'
import {
  BookOpen,
  Download,
  Ellipsis,
  FilePlus2,
  FolderInput,
  Pencil,
  Plus,
  Trash2
} from 'lucide-react'
import { MenuButton } from './Menu'

export function ProjectBar({ onOpen }: { onOpen(): void }): React.JSX.Element {
  const t = useT()
  const projects = useWorkspace((s) => s.projects)
  const activeProjectId = useWorkspace((s) => s.activeProjectId)
  const openProject = useWorkspace((s) => s.openProject)
  const renameProject = useWorkspace((s) => s.renameProject)
  const removeProject = useWorkspace((s) => s.removeProject)
  const importProject = useWorkspace((s) => s.importProject)
  const exportProject = useWorkspace((s) => s.exportProject)

  return (
    <section className="side-section" data-tour="project-bar">
      <div className="side-heading">
        <span>{t('project.heading')}</span>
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
      </div>
      {projects.length === 0 && <p className="muted">{t('project.empty')}</p>}
      <ul className="side-list">
        {projects.map((p) => (
          <li key={p.id} className={`side-item ${p.id === activeProjectId ? 'active' : ''}`}>
            <button
              className="side-item-title"
              onClick={() => {
                onOpen()
                void openProject(p.id)
              }}
            >
              <span className="project-icon">
                <BookOpen />
              </span>
              <span className="side-item-text">{p.title}</span>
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
                {
                  key: 'delete',
                  label: t('common.delete'),
                  icon: <Trash2 />,
                  danger: true,
                  onSelect: () => {
                    if (window.confirm(t('project.confirmDelete', { name: p.title }))) {
                      void removeProject(p.id)
                    }
                  }
                }
              ]}
            >
              <Ellipsis />
            </MenuButton>
          </li>
        ))}
      </ul>
    </section>
  )
}
