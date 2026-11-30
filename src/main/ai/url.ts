import type { ProviderProtocol } from '../../shared/ai'
import { AI_LIMITS } from '../../shared/ai'
import { AIServiceError } from './errors'

const BLOCKED_HOSTS = new Set(['169.254.169.254', 'metadata.google.internal'])
const LOOPBACK = new Set(['localhost', '127.0.0.1', '::1', '[::1]'])

function isPrivateIPv4(host: string): boolean {
  const match = /^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/.exec(host)
  if (!match) return false
  const octets = match.slice(1).map(Number)
  if (octets.some((part) => part > 255)) return false
  const [a, b] = octets
  return (
    a === 10 ||
    a === 127 ||
    (a === 169 && b === 254) ||
    (a === 172 && b >= 16 && b <= 31) ||
    (a === 192 && b === 168)
  )
}

function isPrivateHost(host: string): boolean {
  const clean = host.toLowerCase()
  if (LOOPBACK.has(clean)) return true
  if (isPrivateIPv4(clean)) return true
  if (clean.startsWith('[') && clean.endsWith(']')) {
    const inner = clean.slice(1, -1)
    return inner === '::1' || /^(fc|fd|fe80)/.test(inner)
  }
  if (/^(fc|fd|fe80)/.test(clean)) return true
  return clean.endsWith('.local')
}

/** HTTPS is required for remote providers; plain HTTP is limited to the local machine or LAN. */
export function normalizeBaseURL(input: string, protocol: ProviderProtocol): string {
  const raw = input.trim()
  if (!raw) {
    throw new AIServiceError('INVALID_BASE_URL', 'The base URL is required.')
  }
  if (raw.length > AI_LIMITS.baseURL.max) {
    throw new AIServiceError('INVALID_BASE_URL', 'The base URL is too long.')
  }
  let url: URL
  try {
    url = new URL(raw)
  } catch {
    throw new AIServiceError('INVALID_BASE_URL', 'Enter a full http:// or https:// URL.')
  }
  if (url.protocol !== 'http:' && url.protocol !== 'https:') {
    throw new AIServiceError('INVALID_BASE_URL', 'Only http:// and https:// URLs are allowed.')
  }
  if (url.username || url.password) {
    throw new AIServiceError('INVALID_BASE_URL', 'Do not put credentials in the URL.')
  }
  if (BLOCKED_HOSTS.has(url.hostname.toLowerCase())) {
    throw new AIServiceError('INVALID_BASE_URL', 'This host is not allowed.')
  }
  if (url.protocol === 'http:' && !isPrivateHost(url.hostname)) {
    throw new AIServiceError(
      'INVALID_BASE_URL',
      'Remote providers must use HTTPS. HTTP is only allowed for localhost or LAN addresses.'
    )
  }

  let path = url.pathname.replace(/\/{2,}/g, '/').replace(/\/+$/, '')
  path = stripEndpoint(path)
  path = dedupeVersion(path)

  if ((protocol === 'openai' || protocol === 'anthropic') && !/\/v\d+$/i.test(path)) {
    path = `${path}/v1`
  }
  url.pathname = path
  url.hash = ''
  return url.toString().replace(/\/$/, '')
}

function stripEndpoint(path: string): string {
  let next = path
  const suffixes = ['/chat/completions', '/completions', '/models', '/messages', '/responses']
  let changed = true
  while (changed) {
    changed = false
    for (const suffix of suffixes) {
      if (next.toLowerCase().endsWith(suffix)) {
        next = next.slice(0, -suffix.length).replace(/\/+$/, '')
        changed = true
      }
    }
  }
  return next
}

function dedupeVersion(path: string): string {
  return path.replace(/(\/v\d+)(?:\/v\d+)+$/i, '$1')
}

/** The models endpoint for discovery; the chat endpoint is owned by each adapter. */
export function modelsURL(baseURL: string): string {
  const url = new URL(baseURL)
  url.pathname = `${url.pathname.replace(/\/+$/, '')}/models`
  return url.toString()
}

export function isLocalBaseURL(baseURL: string): boolean {
  try {
    return isPrivateHost(new URL(baseURL).hostname)
  } catch {
    return false
  }
}
