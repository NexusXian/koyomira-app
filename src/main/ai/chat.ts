import type { WebContents } from 'electron'
import { IPC } from '../../shared/api'
import type {
  AIChatRequest,
  AIChatStartResult,
  AIStreamEnvelope,
  AIStreamEvent
} from '../../shared/ai'
import { AIServiceError, toAIError } from './errors'
import { prepareAIRequest, streamPrepared } from './service'

interface ActiveRequest {
  controller: AbortController
  senderId: number
}

const active = new Map<string, ActiveRequest>()
const watchedSenders = new Set<number>()

function activeForSender(senderId: number): number {
  let count = 0
  for (const task of active.values()) if (task.senderId === senderId) count++
  return count
}

function cancelAllForSender(senderId: number): void {
  for (const [requestId, task] of active) {
    if (task.senderId !== senderId) continue
    task.controller.abort()
    active.delete(requestId)
  }
}

/** Starts a streaming request and returns immediately; chunks arrive on IPC.aiStreamEvent. */
export function startChat(sender: WebContents, request: AIChatRequest): AIChatStartResult {
  try {
    if (activeForSender(sender.id) >= 3) {
      throw new AIServiceError(
        'RATE_LIMITED',
        'Too many AI requests are running. Wait for one to finish.'
      )
    }
    const prepared = prepareAIRequest(request)
    if (active.has(prepared.requestId)) {
      throw new AIServiceError('RATE_LIMITED', 'This AI request id is already in use.')
    }
    const controller = new AbortController()
    const { requestId } = prepared
    active.set(requestId, { controller, senderId: sender.id })

    if (!watchedSenders.has(sender.id)) {
      watchedSenders.add(sender.id)
      sender.once('destroyed', () => {
        watchedSenders.delete(sender.id)
        cancelAllForSender(sender.id)
      })
    }

    const send = (event: AIStreamEvent): void => {
      if (sender.isDestroyed()) return
      const envelope: AIStreamEnvelope = { requestId, event }
      try {
        sender.send(IPC.aiStreamEvent, envelope)
      } catch {
        // The window can close between isDestroyed() and send().
      }
    }

    void (async () => {
      try {
        for await (const event of streamPrepared(prepared, controller.signal)) send(event)
      } catch (error) {
        send({ type: 'error', error: toAIError(error) })
      } finally {
        active.delete(requestId)
      }
    })()

    return { ok: true, requestId, providerId: prepared.providerId, modelId: prepared.modelId }
  } catch (error) {
    return { ok: false, error: toAIError(error) }
  }
}

export function cancelChat(senderId: number, requestId: string): void {
  const task = active.get(requestId)
  if (!task || task.senderId !== senderId) return
  task.controller.abort()
  active.delete(requestId)
}
