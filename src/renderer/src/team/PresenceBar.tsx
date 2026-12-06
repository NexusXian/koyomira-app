import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import type { ID } from '../../../shared/types'
import type { TeamPresenceViewer } from '../../../shared/team'
import { CloudAvatar } from '../components/CloudAvatar'
import { useCloud } from '../stores/cloud'
import { useNav } from '../stores/nav'
import { useT } from '../stores/settings'
import { useTeam } from '../stores/team'
import { useWorkspace } from '../stores/workspace'

const HEARTBEAT_MS = 5000
const MAX_AVATARS = 4

/** Feishu-style presence: teammates reading the same team script, with where they are. */
export function PresenceBar(): React.JSX.Element | null {
  const t = useT()
  const page = useNav((s) => s.page)
  const activeProjectId = useWorkspace((s) => s.activeProjectId)
  const chapters = useWorkspace((s) => s.chapters)
  const activeChapterId = useWorkspace((s) => s.activeChapterId)
  const local = useTeam((s) => s.local)
  const userId = useCloud((s) => s.status.user?.id ?? null)
  const link = local.find((item) => item.projectId === activeProjectId && !item.removed)
  const enabled = page === 'script' && Boolean(userId && activeProjectId && link)
  const workspaceId = link?.workspaceId ?? null

  const location = useMemo(() => {
    const chapter = chapters.find((item) => item.id === activeChapterId)
    if (!chapter) return ''
    const parent = chapter.parentId
      ? chapters.find((item) => item.id === chapter.parentId)
      : undefined
    return [parent?.title, chapter.title].filter(Boolean).join(' · ')
  }, [activeChapterId, chapters])

  const viewers = usePresence(activeProjectId, location, enabled)
  const others = userId ? viewers.filter((viewer) => viewer.id !== userId) : []
  const [anchor, setAnchor] = useState<DOMRect | null>(null)
  const [avatars, setAvatars] = useState<Record<number, string | null>>({})
  const popRef = useRef<HTMLDivElement>(null)
  const triggerRef = useRef<HTMLButtonElement>(null)

  // Avatars come from one member-list fetch per visit, not from every heartbeat.
  useEffect(() => {
    if (!enabled || !workspaceId) return
    let live = true
    void window.api.team
      .members(workspaceId)
      .then((members) => {
        if (!live) return
        const next: Record<number, string | null> = {}
        for (const member of members) next[member.id] = member.avatar
        setAvatars(next)
      })
      .catch(() => {})
    return () => {
      live = false
    }
  }, [enabled, workspaceId])

  useEffect(() => {
    if (!anchor) return
    const onDown = (event: MouseEvent): void => {
      const target = event.target as Node
      if (popRef.current?.contains(target) || triggerRef.current?.contains(target)) return
      setAnchor(null)
    }
    const dismiss = (): void => setAnchor(null)
    const onKey = (event: KeyboardEvent): void => {
      if (event.key === 'Escape') dismiss()
    }
    document.addEventListener('mousedown', onDown)
    document.addEventListener('keydown', onKey)
    window.addEventListener('resize', dismiss)
    window.addEventListener('blur', dismiss)
    return () => {
      document.removeEventListener('mousedown', onDown)
      document.removeEventListener('keydown', onKey)
      window.removeEventListener('resize', dismiss)
      window.removeEventListener('blur', dismiss)
    }
  }, [anchor])

  useLayoutEffect(() => {
    const el = popRef.current
    if (!el || !anchor) return
    const rect = el.getBoundingClientRect()
    const margin = 8
    const left = Math.max(
      margin,
      Math.min(anchor.right - rect.width, window.innerWidth - rect.width - margin)
    )
    el.style.left = `${left}px`
    el.style.top = `${Math.min(anchor.bottom + 6, window.innerHeight - rect.height - margin)}px`
  }, [anchor])

  if (!enabled || others.length === 0) return null
  const title = t('presence.viewing', { n: others.length })

  return (
    <>
      <button
        ref={triggerRef}
        type="button"
        className="presence-trigger"
        title={title}
        aria-label={title}
        aria-haspopup="dialog"
        aria-expanded={Boolean(anchor)}
        onClick={(event) => {
          const rect = event.currentTarget.getBoundingClientRect()
          setAnchor((current) => (current ? null : rect))
        }}
      >
        {others.slice(0, MAX_AVATARS).map((viewer) => (
          <span className="presence-avatar" key={viewer.id}>
            <CloudAvatar
              name={viewer.nickname || viewer.username}
              avatar={avatars[viewer.id] ?? null}
            />
          </span>
        ))}
        {others.length > MAX_AVATARS && (
          <span className="presence-more">+{others.length - MAX_AVATARS}</span>
        )}
      </button>
      {anchor &&
        createPortal(
          <div
            ref={popRef}
            className="presence-pop"
            role="dialog"
            aria-label={title}
            style={{ left: anchor.left, top: anchor.bottom + 6 }}
          >
            <span className="presence-pop-title">{title}</span>
            <ul className="presence-list">
              {others.map((viewer) => (
                <li key={viewer.id} className="presence-list-item">
                  <span className="presence-list-avatar">
                    <CloudAvatar
                      name={viewer.nickname || viewer.username}
                      avatar={avatars[viewer.id] ?? null}
                    />
                  </span>
                  <span className="presence-list-text">
                    <span className="presence-list-name">{viewer.nickname || viewer.username}</span>
                    <span className="presence-list-location">
                      {viewer.location || t('presence.script')}
                    </span>
                  </span>
                </li>
              ))}
            </ul>
          </div>,
          document.body
        )}
    </>
  )
}

/** Sends a heartbeat while enabled and returns the viewers the server reported. */
function usePresence(
  projectId: ID | null,
  location: string,
  enabled: boolean
): TeamPresenceViewer[] {
  const [state, setState] = useState<{ project: ID | null; viewers: TeamPresenceViewer[] }>({
    project: null,
    viewers: []
  })
  const locationRef = useRef(location)
  const beatRef = useRef<(() => Promise<void>) | null>(null)
  const sessionRef = useRef<object | null>(null)

  useEffect(() => {
    locationRef.current = location
  }, [location])

  useEffect(() => {
    if (!enabled || !projectId) {
      beatRef.current = null
      return
    }
    const session = {}
    const project = projectId
    sessionRef.current = session
    let cancelled = false
    const beat = async (): Promise<void> => {
      try {
        const next = await window.api.team.presence(project, { location: locationRef.current })
        if (!cancelled && sessionRef.current === session) setState({ project, viewers: next })
      } catch {
        // Presence is optional; a dropped heartbeat hides the list until the next one works.
        if (!cancelled && sessionRef.current === session) setState({ project, viewers: [] })
      }
    }
    beatRef.current = beat
    void beat()
    const timer = window.setInterval(() => void beat(), HEARTBEAT_MS)
    return () => {
      cancelled = true
      window.clearInterval(timer)
      if (beatRef.current === beat) beatRef.current = null
      // Defer the leave so StrictMode's effect replay can claim the new session first.
      window.setTimeout(() => {
        if (sessionRef.current !== session) return
        sessionRef.current = null
        void window.api.team.leavePresence(project).catch(() => {})
      }, 0)
    }
  }, [enabled, projectId])

  // A scene or tab change updates teammates immediately without restarting the session.
  useEffect(() => {
    if (enabled) void beatRef.current?.()
  }, [location, enabled])

  return enabled && state.project === projectId ? state.viewers : []
}
