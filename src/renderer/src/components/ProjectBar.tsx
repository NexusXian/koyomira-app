import { promptNewProject, useWorkspace } from '../stores/workspace'
import { askText } from '../stores/prompt'
import { useT } from '../stores/settings'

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
    <section className="side-section">
      <div className="side-heading">
        <span>{t('project.heading')}</span>
      </div>
      <div className="project-actions">
        <button
          className="project-action primary-action"
          onClick={async () => {
            if (await promptNewProject()) onOpen()
          }}
        >
          <span className="plus">+</span>
          {t('project.new')}
        </button>
        <button
          className="project-action"
          onClick={async () => {
            if (await importProject()) onOpen()
          }}
          title={t('project.import')}
        >
          {t('project.import')}
        </button>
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
              <span className="dot" />
              {p.title}
            </button>
            <span className="row-actions">
              <button
                className="icon-btn"
                title={t('project.export')}
                onClick={() => void exportProject(p.id)}
              >
                ⤓
              </button>
              <button
                className="icon-btn"
                title={t('common.rename')}
                onClick={async () => {
                  const title = await askText(t('project.namePrompt'), p.title)
                  if (title) await renameProject(p.id, title)
                }}
              >
                ✎
              </button>
              <button
                className="icon-btn danger"
                title={t('common.delete')}
                onClick={() => {
                  if (window.confirm(t('project.confirmDelete', { name: p.title }))) {
                    void removeProject(p.id)
                  }
                }}
              >
                ✕
              </button>
            </span>
          </li>
        ))}
      </ul>
    </section>
  )
}
