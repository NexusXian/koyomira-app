import { APICallError } from 'ai'
import type { AIError, AIErrorCode } from '../../shared/ai'

/** An error that can cross IPC: it carries a stable code and no request headers. */
export class AIServiceError extends Error {
  readonly code: AIErrorCode
  readonly statusCode?: number
  readonly detail?: string
  readonly retryable?: boolean

  constructor(
    code: AIErrorCode,
    message: string,
    options: { statusCode?: number; detail?: string; retryable?: boolean; cause?: unknown } = {}
  ) {
    super(message, options.cause === undefined ? undefined : { cause: options.cause })
    this.name = 'AIServiceError'
    this.code = code
    this.statusCode = options.statusCode
    this.detail = options.detail
    this.retryable = options.retryable
  }
}

export function fail(
  code: AIErrorCode,
  message: string,
  options?: ConstructorParameters<typeof AIServiceError>[2]
): never {
  throw new AIServiceError(code, message, options)
}

const MAX_DETAIL = 600

/** Removes credentials and control characters from provider response details. */
export function sanitizeDetail(value: string): string {
  return Array.from(
    value
      .replace(/Bearer\s+[A-Za-z0-9._~+/=-]+/gi, 'Bearer [redacted]')
      .replace(/\bsk-[A-Za-z0-9_-]{8,}\b/g, '[redacted]')
      .replace(/\b(api[_-]?key|authorization|x-api-key)\b\s*[:=]\s*\S+/gi, '$1=[redacted]')
  )
    .filter((char) => char === '\n' || char === '\t' || char >= ' ')
    .join('')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, MAX_DETAIL)
}

export function errorFromStatus(
  status: number,
  detail: string,
  fallback: AIErrorCode = 'UNKNOWN_ERROR'
): AIServiceError {
  const safe = sanitizeDetail(detail)
  if (status === 401 || status === 403) {
    return new AIServiceError('INVALID_API_KEY', 'The provider rejected the API key.', {
      statusCode: status,
      detail: safe
    })
  }
  if (status === 402) {
    return new AIServiceError('QUOTA_EXCEEDED', 'The provider account is out of quota.', {
      statusCode: status,
      detail: safe
    })
  }
  if (status === 404 || status === 405) {
    return new AIServiceError(fallback, `The provider returned ${status}.`, {
      statusCode: status,
      detail: safe
    })
  }
  if (status === 408 || status === 504) {
    return new AIServiceError('REQUEST_TIMEOUT', 'The provider took too long to respond.', {
      statusCode: status,
      detail: safe,
      retryable: true
    })
  }
  if (status === 429) {
    return new AIServiceError('RATE_LIMITED', 'The provider is rate limiting requests.', {
      statusCode: status,
      detail: safe,
      retryable: true
    })
  }
  if (status >= 500) {
    return new AIServiceError('CONNECTION_FAILED', `The provider failed with status ${status}.`, {
      statusCode: status,
      detail: safe,
      retryable: true
    })
  }
  return new AIServiceError('UNKNOWN_ERROR', `The provider returned status ${status}.`, {
    statusCode: status,
    detail: safe
  })
}

function isAbort(error: unknown): boolean {
  return (
    (error instanceof Error && error.name === 'AbortError') ||
    (typeof error === 'object' && error !== null && 'name' in error && error.name === 'AbortError')
  )
}

function isTimeout(error: unknown): boolean {
  return (
    (error instanceof Error && error.name === 'TimeoutError') ||
    (typeof error === 'object' &&
      error !== null &&
      'name' in error &&
      error.name === 'TimeoutError')
  )
}

function isNetwork(error: unknown): boolean {
  if (!(error instanceof Error)) return false
  const text = `${error.name} ${error.message} ${String(error.cause ?? '')}`
  return /fetch failed|ECONNREFUSED|ENOTFOUND|EAI_AGAIN|ECONNRESET|ETIMEDOUT|network/i.test(text)
}

/** Converts SDK, fetch and validation failures into a serializable AI error. */
export function toAIError(error: unknown, fallback: AIErrorCode = 'UNKNOWN_ERROR'): AIError {
  if (error instanceof AIServiceError) {
    return {
      code: error.code,
      message: error.message,
      statusCode: error.statusCode,
      detail: error.detail,
      retryable: error.retryable
    }
  }
  if (isAbort(error)) {
    return { code: 'REQUEST_ABORTED', message: 'The request was cancelled.' }
  }
  if (isTimeout(error)) {
    return { code: 'REQUEST_TIMEOUT', message: 'The request timed out.', retryable: true }
  }
  if (APICallError.isInstance(error)) {
    const detail = sanitizeDetail(
      [error.message, error.responseBody ?? ''].filter(Boolean).join(' · ')
    )
    const mapped = errorFromStatus(error.statusCode ?? 0, detail, fallback)
    return {
      code: mapped.code,
      message: mapped.message,
      statusCode: error.statusCode,
      detail,
      retryable: mapped.retryable
    }
  }
  if (isNetwork(error)) {
    return {
      code: 'CONNECTION_FAILED',
      message: 'Could not reach the provider. Check the base URL and network connection.',
      retryable: true
    }
  }
  const message = error instanceof Error ? sanitizeDetail(error.message) : ''
  if (/invalid json|json parse|unexpected token/i.test(message)) {
    return { code: 'INVALID_RESPONSE', message: 'The provider returned an unreadable response.' }
  }
  return {
    code: fallback,
    message: message || 'The AI request failed.',
    detail: message || undefined
  }
}
