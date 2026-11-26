import { SHORTCUT_COMMANDS, type ShortcutCommand } from '../../../shared/settings'

interface Parsed {
  mod: 'cmdorctrl' | 'ctrl' | 'meta' | null
  shift: boolean
  alt: boolean
  key: string
}

/** Electron accelerator ("CmdOrCtrl+Shift+Z") split into modifiers and one key name. */
export function parseAccelerator(accelerator: string): Parsed | null {
  const parts = accelerator.split('+').filter(Boolean)
  if (!parts.length) return null
  const key = parts.pop()!
  const parsed: Parsed = { mod: null, shift: false, alt: false, key }
  for (const part of parts) {
    if (part === 'CmdOrCtrl' || part === 'Ctrl' || part === 'Meta')
      parsed.mod = part.toLowerCase() as Parsed['mod']
    else if (part === 'Shift') parsed.shift = true
    else if (part === 'Alt') parsed.alt = true
    else return null
  }
  return parsed
}

const KEY_NAMES: Record<string, string> = {
  ' ': 'Space',
  Escape: 'Escape',
  Esc: 'Escape',
  Enter: 'Enter',
  Return: 'Enter',
  '+': 'Plus',
  '=': 'Equal',
  ',': 'Comma',
  '.': 'Period',
  '/': 'Slash',
  '\\': 'Backslash',
  ';': 'Semicolon',
  "'": 'Quote',
  '[': 'LeftBracket',
  ']': 'RightBracket',
  '`': 'Backquote',
  '~': 'Tilde',
  ArrowUp: 'Up',
  ArrowDown: 'Down',
  ArrowLeft: 'Left',
  ArrowRight: 'Right'
}

/** The accelerator key name for the pressed key, taken from the physical key where possible. */
function eventKey(e: KeyboardEvent): string {
  const code = e.code
  const typed = /^(?:Key|Digit|Numpad)([A-Za-z0-9])$/.exec(code)
  if (typed) return typed[1].toUpperCase()
  if (/^F\d{1,2}$/.test(code)) return code
  return KEY_NAMES[code] ?? KEY_NAMES[e.key] ?? e.key.toUpperCase()
}

export function acceleratorFromEvent(e: KeyboardEvent, isMac: boolean): string {
  const parts: string[] = []
  if (isMac ? e.metaKey : e.ctrlKey) parts.push('CmdOrCtrl')
  if (e.ctrlKey && isMac) parts.push('Ctrl')
  if (e.metaKey && !isMac) parts.push('Meta')
  if (e.altKey) parts.push('Alt')
  if (e.shiftKey) parts.push('Shift')
  parts.push(eventKey(e))
  return parts.join('+')
}

/** True when every modifier of the accelerator is pressed and no other one is. */
export function matchesShortcut(e: KeyboardEvent, accelerator: string, isMac: boolean): boolean {
  const p = parseAccelerator(accelerator)
  if (!p) return false
  const wantsCtrl = p.mod === 'ctrl' || (p.mod === 'cmdorctrl' && !isMac)
  const wantsMeta = p.mod === 'meta' || (p.mod === 'cmdorctrl' && isMac)
  return (
    e.ctrlKey === wantsCtrl &&
    e.metaKey === wantsMeta &&
    e.shiftKey === p.shift &&
    e.altKey === p.alt &&
    eventKey(e) === p.key
  )
}

/** The command bound to the pressed keys, following the order of SHORTCUT_COMMANDS. */
export function shortcutForEvent(
  e: KeyboardEvent,
  shortcuts: Record<ShortcutCommand, string>,
  isMac: boolean
): ShortcutCommand | null {
  for (const command of SHORTCUT_COMMANDS) {
    if (matchesShortcut(e, shortcuts[command], isMac)) return command
  }
  return null
}

const MAC_SYMBOLS: Record<string, string> = {
  CmdOrCtrl: '⌘',
  Ctrl: '⌃',
  Meta: '⌘',
  Alt: '⌥',
  Shift: '⇧',
  Enter: '↵',
  Up: '↑',
  Down: '↓',
  Left: '←',
  Right: '→',
  Space: 'Space',
  Backspace: '⌫',
  Delete: '⌦',
  Escape: 'Esc'
}

/** Keys as shown in menus and settings. */
export function formatAccelerator(accelerator: string, isMac: boolean): string {
  const parts = accelerator.split('+').filter(Boolean)
  if (isMac) return parts.map((p) => MAC_SYMBOLS[p] ?? p.toUpperCase()).join('')
  return parts
    .map((p) =>
      p === 'CmdOrCtrl' ? 'Ctrl' : p === 'Meta' ? 'Win' : p.length === 1 ? p.toUpperCase() : p
    )
    .join('+')
}

/** Shortcuts that are bound to the same keys as `command`. */
export function shortcutConflicts(
  shortcuts: Record<ShortcutCommand, string>,
  command: ShortcutCommand
): ShortcutCommand[] {
  const keys = shortcuts[command]
  return SHORTCUT_COMMANDS.filter((c) => c !== command && shortcuts[c] === keys)
}
