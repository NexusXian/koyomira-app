import { execFile } from 'child_process'

/** Buffer large enough for system_profiler's font report, which is several MB. */
const MAX_BUFFER = 32 * 1024 * 1024

let cached: Promise<string[]> | null = null

/** Font family names installed on the machine; cached for the session unless refreshed. */
export function listSystemFonts(refresh = false): Promise<string[]> {
  if (!cached || refresh) cached = readFonts().catch(() => [])
  return cached
}

function readFonts(): Promise<string[]> {
  if (process.platform === 'darwin') {
    // fontconfig is instant when present (Homebrew); system_profiler is the built-in fallback.
    return readFcList().then((names) => names ?? readMacFonts())
  }
  if (process.platform === 'win32') return readWindowsFonts()
  return readFcList().then((names) => names ?? [])
}

function exec(command: string, args: string[]): Promise<string> {
  return new Promise((resolve, reject) => {
    execFile(command, args, { maxBuffer: MAX_BUFFER, encoding: 'utf8' }, (error, stdout) => {
      if (error) reject(error)
      else resolve(stdout)
    })
  })
}

async function readFcList(): Promise<string[] | null> {
  try {
    const stdout = await exec('fc-list', ['--format=%{family[0]}\\n'])
    return clean(stdout.split('\n'))
  } catch {
    return null
  }
}

interface FontReport {
  SPFontsDataType?: Array<{ typefaces?: Array<{ family?: string }> }>
}

async function readMacFonts(): Promise<string[]> {
  const stdout = await exec('system_profiler', ['SPFontsDataType', '-json'])
  const report = JSON.parse(stdout) as FontReport
  const names: string[] = []
  for (const file of report.SPFontsDataType ?? []) {
    for (const face of file.typefaces ?? []) {
      if (face.family) names.push(face.family)
    }
  }
  return clean(names)
}

async function readWindowsFonts(): Promise<string[]> {
  const script =
    'Add-Type -AssemblyName System.Drawing; ' +
    '(New-Object System.Drawing.Text.InstalledFontCollection).Families | ForEach-Object { $_.Name }'
  const stdout = await exec('powershell', ['-NoProfile', '-NonInteractive', '-Command', script])
  return clean(stdout.split(/\r?\n/))
}

/** Dedupes by name, drops hidden/system aliases and sorts for the picker. */
function clean(names: string[]): string[] {
  const seen = new Set<string>()
  const out: string[] = []
  for (const raw of names) {
    const name = raw.trim()
    if (!name || name.startsWith('.') || name === 'System Font') continue
    const key = name.toLocaleLowerCase()
    if (seen.has(key)) continue
    seen.add(key)
    out.push(name)
  }
  return out.sort((a, b) => a.localeCompare(b))
}
