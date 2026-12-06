import type {
  CloudProfileInput,
  CloudPullData,
  CloudSettingsDocument,
  CloudProjectState,
  CloudUser
} from '../../shared/cloud'
import { clearSession, getBaseUrl, getRefreshToken, setSession, setUser } from './store'

interface Envelope<T> {
  code: number
  data?: T
  msg?: string
}

interface LoginResult {
  token: string
  user: CloudUser
}

interface PullResult extends CloudProjectState {
  document: unknown
}

export class CloudError extends Error {
  readonly status: number
  readonly code: number
  readonly data: unknown

  constructor(message: string, status = 0, code = 0, data: unknown = null) {
    super(message)
    this.name = 'CloudError'
    this.status = status
    this.code = code
    this.data = data
  }
}

let accessToken: string | null = null
let refreshInFlight: Promise<boolean> | null = null

const endpoint = (path: string): string => `${getBaseUrl()}/api/v1${path}`

function refreshCookie(response: Response): string | null {
  const headers = response.headers as Headers & { getSetCookie?: () => string[] }
  const values =
    typeof headers.getSetCookie === 'function'
      ? headers.getSetCookie()
      : [headers.get('set-cookie') ?? '']
  for (const value of values) {
    const match = /(?:^|,\s*)refresh_token=([^;,\s]*)/.exec(value)
    if (!match) continue
    const token = decodeURIComponent(match[1])
    return token || null
  }
  return null
}

function cookieHeader(token: string): string {
  return `refresh_token=${encodeURIComponent(token)}`
}

async function parseEnvelope<T>(response: Response, operation: string): Promise<T> {
  const text = await response.text()
  let envelope: Envelope<T>
  try {
    envelope = text ? (JSON.parse(text) as Envelope<T>) : { code: 0 }
  } catch {
    throw new CloudError(`${operation}：服务器返回了无法解析的数据`, response.status)
  }
  if (!response.ok || envelope.code !== 0) {
    throw new CloudError(
      envelope.msg || `${operation}失败`,
      response.status,
      envelope.code,
      envelope.data ?? null
    )
  }
  return envelope.data as T
}

function refreshSession(): Promise<boolean> {
  refreshInFlight ??= runRefreshSession().finally(() => {
    refreshInFlight = null
  })
  return refreshInFlight
}

async function runRefreshSession(): Promise<boolean> {
  const token = getRefreshToken()
  if (!token) return false
  let response: Response
  try {
    response = await fetch(endpoint('/auth/refresh'), {
      method: 'POST',
      headers: { Cookie: cookieHeader(token) },
      signal: AbortSignal.timeout(20_000)
    })
  } catch {
    return false
  }
  if (!response.ok) {
    clearSession()
    accessToken = null
    return false
  }
  let data: LoginResult
  try {
    data = await parseEnvelope<LoginResult>(response, '刷新登录')
  } catch {
    clearSession()
    accessToken = null
    return false
  }
  accessToken = data.token
  setSession(data.user, refreshCookie(response) ?? token)
  return true
}

/** Restores a persisted login; the server may reject an idle-expired token. */
export async function restoreSession(): Promise<void> {
  if (!accessToken) await refreshSession()
}

export async function send<T>(
  path: string,
  init: RequestInit,
  options: { auth?: boolean; retry?: boolean; cookie?: string; timeoutMs?: number } = {}
): Promise<T> {
  const auth = options.auth ?? true
  if (auth && !accessToken && !(await refreshSession())) {
    throw new CloudError('登录已失效，请重新登录', 401, 205)
  }
  const headers = new Headers(init.headers)
  if (init.body && !headers.has('Content-Type')) headers.set('Content-Type', 'application/json')
  if (auth && accessToken) headers.set('Authorization', `Bearer ${accessToken}`)
  if (options.cookie) headers.set('Cookie', options.cookie)

  let response: Response
  try {
    response = await fetch(endpoint(path), {
      ...init,
      headers,
      signal: AbortSignal.timeout(options.timeoutMs ?? 60_000)
    })
  } catch (error) {
    if (error instanceof DOMException && error.name === 'TimeoutError') {
      throw new CloudError('连接服务器超时')
    }
    throw new CloudError('无法连接服务器，请检查网络连接')
  }

  if (response.status === 401 && auth && options.retry !== false) {
    if (await refreshSession()) return send<T>(path, init, { ...options, retry: false })
    clearSession()
    accessToken = null
    throw new CloudError('登录已失效，请重新登录', 401, 205)
  }

  return parseEnvelope<T>(response, '请求')
}

export async function login(input: { account: string; password: string }): Promise<CloudUser> {
  let response: Response
  try {
    response = await fetch(endpoint('/auth/login'), {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ account: input.account, password: input.password }),
      signal: AbortSignal.timeout(30_000)
    })
  } catch {
    throw new CloudError('无法连接服务器，请检查网络连接')
  }
  const data = await parseEnvelope<LoginResult>(response, '登录')
  accessToken = data.token
  setSession(data.user, refreshCookie(response))
  return data.user
}

export async function requestRegisterCode(email: string): Promise<void> {
  await send(
    '/auth/verification-codes',
    {
      method: 'POST',
      body: JSON.stringify({ email, purpose: 'register' })
    },
    { auth: false }
  )
}

export async function register(input: {
  username: string
  email: string
  password: string
  confirmPassword: string
  code: string
}): Promise<void> {
  await send(
    '/auth/register',
    {
      method: 'POST',
      body: JSON.stringify({
        username: input.username,
        email: input.email,
        password: input.password,
        confirm_password: input.confirmPassword,
        verification_code: input.code
      })
    },
    { auth: false }
  )
}

export async function logout(): Promise<void> {
  const token = getRefreshToken()
  try {
    await send(
      '/auth/logout',
      { method: 'POST' },
      { auth: false, cookie: token ? cookieHeader(token) : undefined }
    )
  } catch {
    // The local session is cleared even when the server is unreachable.
  }
  clearSession()
  accessToken = null
}

/** Replaces the nickname and avatar; the server's user is kept for the session. */
export async function updateProfile(input: CloudProfileInput): Promise<void> {
  const user = await send<CloudUser>('/me/profile', {
    method: 'PUT',
    body: JSON.stringify(input)
  })
  setUser(user)
}

export function hasSession(): boolean {
  return Boolean(accessToken || getRefreshToken())
}

export async function manifest(): Promise<CloudProjectState[]> {
  const data = await send<{ server_time: string; projects: CloudProjectState[] }>(
    '/sync/manifest',
    {
      method: 'GET'
    }
  )
  return data.projects
}

export async function pull(projectId: string): Promise<CloudPullData> {
  return send<PullResult>(`/sync/projects/${encodeURIComponent(projectId)}`, { method: 'GET' })
}

export async function push(
  projectId: string,
  baseRevision: number,
  document: unknown
): Promise<CloudProjectState> {
  return send<CloudProjectState>(`/sync/projects/${encodeURIComponent(projectId)}`, {
    method: 'PUT',
    body: JSON.stringify({ base_revision: baseRevision, document })
  })
}

export async function remove(projectId: string): Promise<CloudProjectState> {
  return send<CloudProjectState>(`/sync/projects/${encodeURIComponent(projectId)}`, {
    method: 'DELETE'
  })
}

export async function fetchSettings(): Promise<CloudSettingsDocument | null> {
  const data = await send<{ settings: unknown; revision: number; updated_at: string | null }>(
    '/me/settings',
    { method: 'GET' }
  )
  if (!data || data.settings === null || data.settings === undefined) return null
  return { settings: data.settings, revision: data.revision, updated_at: data.updated_at }
}

export async function saveSettings(settings: unknown): Promise<void> {
  await send('/me/settings', {
    method: 'PUT',
    body: JSON.stringify({ settings })
  })
}
