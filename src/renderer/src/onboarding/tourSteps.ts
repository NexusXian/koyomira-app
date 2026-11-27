import type { MessageKey } from '../../../shared/messages'
import { useLayout } from '../stores/layout'
import type { Page } from '../stores/nav'
import { useWorkspace } from '../stores/workspace'

export interface TourStep {
  id: string
  /** CSS selector of the highlighted element, marked with a `data-tour` attribute. */
  target: string
  titleKey: MessageKey
  descriptionKey: MessageKey
  placement: 'top' | 'bottom' | 'left' | 'right'
  /** Page that shows the target; the tour opens it before looking for the element. */
  route?: Page
  /** Steps whose precondition fails are left out, e.g. sidebar sections while it is collapsed. */
  when?(): boolean
}

const hasProject = (): boolean => Boolean(useWorkspace.getState().activeProjectId)
const sidebarOpen = (): boolean => !useLayout.getState().collapsed.left
const rightPanelOpen = (): boolean => hasProject() && !useLayout.getState().collapsed.right
const sceneOpen = (): boolean => Boolean(useWorkspace.getState().activeChapterId)

export const TOUR_STEPS: TourStep[] = [
  {
    id: 'project',
    target: '[data-tour="project-bar"]',
    titleKey: 'tour.project.title',
    descriptionKey: 'tour.project.description',
    placement: 'right',
    when: sidebarOpen
  },
  {
    id: 'first-project',
    target: '[data-tour="welcome-cards"]',
    titleKey: 'tour.firstProject.title',
    descriptionKey: 'tour.firstProject.description',
    placement: 'top',
    route: 'script',
    when: () => !hasProject()
  },
  {
    id: 'tree',
    target: '[data-tour="chapter-tree"]',
    titleKey: 'tour.tree.title',
    descriptionKey: 'tour.tree.description',
    placement: 'right',
    when: () => hasProject() && sidebarOpen()
  },
  {
    id: 'script',
    target: '[data-tour="script-editor"]',
    titleKey: 'tour.script.title',
    descriptionKey: 'tour.script.description',
    placement: 'top',
    route: 'script',
    when: hasProject
  },
  {
    id: 'outline',
    target: '[data-tour="outline-page"]',
    titleKey: 'tour.outline.title',
    descriptionKey: 'tour.outline.description',
    placement: 'top',
    route: 'outline',
    when: hasProject
  },
  {
    id: 'characters',
    target: '[data-tour="character-panel"]',
    titleKey: 'tour.characters.title',
    descriptionKey: 'tour.characters.description',
    placement: 'left',
    route: 'script',
    when: rightPanelOpen
  },
  {
    id: 'variables',
    target: '[data-tour="variable-panel"]',
    titleKey: 'tour.variables.title',
    descriptionKey: 'tour.variables.description',
    placement: 'left',
    when: rightPanelOpen
  },
  {
    id: 'snapshots',
    target: '[data-tour="snapshot-panel"]',
    titleKey: 'tour.snapshots.title',
    descriptionKey: 'tour.snapshots.description',
    placement: 'left',
    when: () => rightPanelOpen() && sceneOpen()
  }
]
