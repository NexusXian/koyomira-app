import { useT } from '../stores/settings'
import { promptNewProject, useWorkspace } from '../stores/workspace'
import { FilePlus2, FolderInput, Users } from 'lucide-react'

/** Shown when no project is open: large entry cards for creating or importing a project. */
export function EmptyWorkspace({
  onOpen,
  onJoinTeam
}: {
  onOpen(): void
  onJoinTeam?(): void
}): React.JSX.Element {
  const t = useT()
  const importProject = useWorkspace((s) => s.importProject)

  return (
    <main className="editor empty welcome">
      <h2 className="welcome-title">{t('app.emptyProject')}</h2>
      <div className="welcome-cards" data-tour="welcome-cards">
        <button
          className="welcome-card"
          onClick={async () => {
            if (await promptNewProject()) onOpen()
          }}
        >
          <span className="welcome-icon new">
            <FilePlus2 />
          </span>
          <span className="welcome-label">{t('project.new')}</span>
          <span className="welcome-desc">{t('project.newDesc')}</span>
        </button>
        <button
          className="welcome-card"
          onClick={async () => {
            if (await importProject()) onOpen()
          }}
        >
          <span className="welcome-icon import">
            <FolderInput />
          </span>
          <span className="welcome-label">{t('project.import')}</span>
          <span className="welcome-desc">{t('project.importDesc')}</span>
        </button>
        {onJoinTeam && (
          <button className="welcome-card" onClick={onJoinTeam}>
            <span className="welcome-icon import">
              <Users />
            </span>
            <span className="welcome-label">{t('team.join')}</span>
            <span className="welcome-desc">{t('team.joinDesc')}</span>
          </button>
        )}
      </div>
    </main>
  )
}
