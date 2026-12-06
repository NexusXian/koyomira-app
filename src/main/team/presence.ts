import type { TeamPresenceViewer } from '../../shared/team'
import { hasSession } from '../cloud/client'
import { getUser } from '../cloud/store'
import * as client from './client'

/** Signed-out users have no presence; the app hides the viewer list anyway. */
export async function teamPresenceHeartbeat(
  projectId: string,
  location: string
): Promise<TeamPresenceViewer[]> {
  if (!getUser() || !hasSession()) return []
  return client.heartbeatPresence(projectId, location)
}

export async function teamPresenceLeave(projectId: string): Promise<void> {
  if (!getUser() || !hasSession()) return
  await client.leavePresence(projectId)
}
