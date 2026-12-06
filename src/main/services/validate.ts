// IPC payloads come from the renderer and are checked before reaching SQL.
export function str(value: unknown, field: string, max = 100_000): string {
  if (typeof value !== 'string') throw new Error(`Invalid ${field}: expected string`)
  if (value.length > max) throw new Error(`Invalid ${field}: too long`)
  return value
}

export function optStr(value: unknown, field: string, max?: number): string | undefined {
  return value === undefined ? undefined : str(value, field, max)
}

export function nullableStr(value: unknown, field: string, max?: number): string | null {
  return value === null || value === undefined ? null : str(value, field, max)
}

/** undefined leaves the field unchanged; null or blank clears it. */
export function optNullableStr(
  value: unknown,
  field: string,
  max?: number
): string | null | undefined {
  if (value === undefined) return undefined
  if (value === null) return null
  return str(value, field, max).trim() || null
}

export function title(value: unknown, field: string): string {
  const s = str(value, field, 200).trim()
  if (!s) throw new Error(`Invalid ${field}: must not be empty`)
  return s
}

export function oneOf<T extends string>(value: unknown, allowed: readonly T[], field: string): T {
  if (typeof value !== 'string' || !allowed.includes(value as T)) {
    throw new Error(`Invalid ${field}: expected one of ${allowed.join(', ')}`)
  }
  return value as T
}

export function obj(value: unknown, field: string): Record<string, unknown> {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) {
    throw new Error(`Invalid ${field}: expected object`)
  }
  return value as Record<string, unknown>
}

export function arr(value: unknown, field: string, max = 20_000): unknown[] {
  if (!Array.isArray(value)) throw new Error(`Invalid ${field}: expected array`)
  if (value.length > max) throw new Error(`Invalid ${field}: too many items`)
  return value
}

export function optBool(value: unknown, field: string): boolean | undefined {
  if (value === undefined) return undefined
  if (typeof value !== 'boolean') throw new Error(`Invalid ${field}: expected boolean`)
  return value
}

export function bool(value: unknown, field: string): boolean {
  if (typeof value !== 'boolean') throw new Error(`Invalid ${field}: expected boolean`)
  return value
}

/** undefined leaves the field unchanged; null clears it; otherwise a whole number >= 0. */
export function optNatural(value: unknown, field: string): number | null | undefined {
  if (value === undefined) return undefined
  if (value === null) return null
  if (typeof value !== 'number' || !Number.isInteger(value) || value < 0) {
    throw new Error(`Invalid ${field}: expected a whole number >= 0`)
  }
  return value
}

export function positiveInt(value: unknown, field: string): number {
  if (typeof value !== 'number' || !Number.isInteger(value) || value <= 0) {
    throw new Error(`Invalid ${field}: expected a positive integer`)
  }
  return value
}

const BACKUP_NAME = /^koyomira-(?:auto|manual|before-restore)-\d{4}-[0-9A-Za-z.-]+\.db$/
const LEGACY_BACKUP_NAME = /^koyomira-\d{4}-[0-9A-Za-z.-]+\.db$/

/** A bare backup file name produced by the backup service; never a path. */
export function backupName(value: unknown, field: string): string {
  const name = str(value, field, 200)
  if (!BACKUP_NAME.test(name) && !LEGACY_BACKUP_NAME.test(name)) {
    throw new Error(`Invalid ${field}: expected a backup file name`)
  }
  return name
}
