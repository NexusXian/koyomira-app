import { z } from 'zod'
import type { UpdateChannel } from '../../shared/updater'
import { send } from '../cloud/client'

// A check must fail fast: the app keeps working on the current version either way.
const CHECK_TIMEOUT_MS = 15_000

const checkResult = z.object({
  has_update: z.boolean(),
  latest_version: z.string().trim().min(1).optional(),
  force_update: z.boolean().default(false),
  release_notes: z.string().max(20_000).nullable().optional(),
  update_url: z.url({ protocol: /^https$/ }).optional()
})

export type UpdateCheck =
  | { has_update: false }
  | {
      has_update: true
      latestVersion: string
      forceUpdate: boolean
      releaseNotes: string | null
      /** Base URL of the update feed, ending with a slash. */
      updateUrl: string
    }

/** Asks the backend which release to move to and where its feed lives; no sign-in is needed. */
export async function checkForUpdate(input: {
  version: string
  platform: string
  arch: string
  channel: UpdateChannel
}): Promise<UpdateCheck> {
  const query = new URLSearchParams(input)
  const value = await send<unknown>(
    `/app/updates/check?${query}`,
    { method: 'GET' },
    { auth: false, timeoutMs: CHECK_TIMEOUT_MS }
  )
  const parsed = checkResult.safeParse(value)
  if (!parsed.success) {
    const issue = parsed.error.issues[0]
    const path = issue?.path.length ? `${issue.path.join('.')}: ` : ''
    throw new Error(`Invalid update check response: ${path}${issue?.message ?? 'invalid value'}`)
  }
  const result = parsed.data
  if (!result.has_update) return { has_update: false }
  if (!result.latest_version || !result.update_url) {
    throw new Error('Invalid update check response: the update lacks a version or a feed URL')
  }
  return {
    has_update: true,
    latestVersion: result.latest_version,
    forceUpdate: result.force_update,
    releaseNotes: result.release_notes ?? null,
    updateUrl: result.update_url.endsWith('/') ? result.update_url : `${result.update_url}/`
  }
}
