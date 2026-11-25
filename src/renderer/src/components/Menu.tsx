import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'

export interface MenuItem {
  key: string
  label: string
  description?: string
  icon?: React.ReactNode
  danger?: boolean
  onSelect(): unknown
}

interface MenuButtonProps {
  items: MenuItem[]
  title: string
  className?: string
  align?: 'start' | 'end'
  children: React.ReactNode
}

/** A button that opens a dropdown menu; arrow keys move between items, Escape closes. */
export function MenuButton({
  items,
  title,
  className = '',
  align = 'start',
  children
}: MenuButtonProps): React.JSX.Element {
  const [anchor, setAnchor] = useState<DOMRect | null>(null)
  const triggerRef = useRef<HTMLButtonElement>(null)

  return (
    <>
      <button
        ref={triggerRef}
        type="button"
        className={`menu-trigger ${className}`}
        title={title}
        aria-label={title}
        aria-haspopup="menu"
        aria-expanded={Boolean(anchor)}
        onClick={(e) => {
          const rect = e.currentTarget.getBoundingClientRect()
          setAnchor((a) => (a ? null : rect))
        }}
      >
        {children}
      </button>
      {anchor && (
        <MenuPopup
          anchor={anchor}
          align={align}
          items={items}
          triggerRef={triggerRef}
          onClose={(refocus) => {
            setAnchor(null)
            if (refocus) triggerRef.current?.focus()
          }}
        />
      )}
    </>
  )
}

interface PopupProps {
  anchor: DOMRect
  align: 'start' | 'end'
  items: MenuItem[]
  triggerRef: React.RefObject<HTMLButtonElement | null>
  onClose(refocus: boolean): void
}

function MenuPopup({ anchor, align, items, triggerRef, onClose }: PopupProps): React.JSX.Element {
  const ref = useRef<HTMLDivElement>(null)

  // Keeps the menu inside the window and flips it above the trigger when there is no room below.
  useLayoutEffect(() => {
    const el = ref.current
    if (!el) return
    const { width, height } = el.getBoundingClientRect()
    const margin = 8
    let left = align === 'end' ? anchor.right - width : anchor.left
    left = Math.max(margin, Math.min(left, window.innerWidth - width - margin))
    let top = anchor.bottom + 4
    if (top + height > window.innerHeight - margin) top = Math.max(margin, anchor.top - height - 4)
    el.style.left = `${left}px`
    el.style.top = `${top}px`
    el.querySelector<HTMLButtonElement>('[role="menuitem"]')?.focus()
  }, [anchor, align])

  useEffect(() => {
    const onDown = (e: MouseEvent): void => {
      const target = e.target as Node
      if (ref.current?.contains(target) || triggerRef.current?.contains(target)) return
      onClose(false)
    }
    const dismiss = (): void => onClose(false)
    document.addEventListener('mousedown', onDown)
    window.addEventListener('resize', dismiss)
    window.addEventListener('blur', dismiss)
    return () => {
      document.removeEventListener('mousedown', onDown)
      window.removeEventListener('resize', dismiss)
      window.removeEventListener('blur', dismiss)
    }
  }, [onClose, triggerRef])

  const onKeyDown = (e: React.KeyboardEvent): void => {
    const buttons = Array.from(
      ref.current?.querySelectorAll<HTMLButtonElement>('[role="menuitem"]') ?? []
    )
    const index = buttons.indexOf(document.activeElement as HTMLButtonElement)
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      e.preventDefault()
      const step = e.key === 'ArrowDown' ? 1 : -1
      buttons[(index + step + buttons.length) % buttons.length]?.focus()
    } else if (e.key === 'Escape') {
      e.preventDefault()
      onClose(true)
    } else if (e.key === 'Tab') {
      onClose(false)
    }
  }

  return createPortal(
    <div
      ref={ref}
      className="menu"
      role="menu"
      style={{ left: anchor.left, top: anchor.bottom + 4 }}
      onKeyDown={onKeyDown}
    >
      {items.map((item) => (
        <button
          key={item.key}
          type="button"
          role="menuitem"
          className={`menu-item ${item.danger ? 'danger' : ''}`}
          onClick={() => {
            onClose(false)
            void item.onSelect()
          }}
        >
          {item.icon && <span className="menu-icon">{item.icon}</span>}
          <span className="menu-text">
            <span className="menu-label">{item.label}</span>
            {item.description && <span className="menu-desc">{item.description}</span>}
          </span>
        </button>
      ))}
    </div>,
    document.body
  )
}
