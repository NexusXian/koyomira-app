import { useId, useMemo } from 'react'
import type { BranchMergeDetail } from '../../../shared/diff'
import { useT } from '../stores/settings'
import { useWorkspace } from '../stores/workspace'
import { describeLine } from './lineText'

interface Props {
  detail: BranchMergeDetail
  value: 'main' | 'branch' | undefined
  onChange(value: 'main' | 'branch'): void
}

/** Base, main and branch side by side; the chosen column becomes the merged scene. */
export function BranchConflictResolver({ detail, value, onChange }: Props): React.JSX.Element {
  const t = useT()
  const name = useId()
  const characters = useWorkspace((s) => s.characters)
  const chapters = useWorkspace((s) => s.chapters)
  const variables = useWorkspace((s) => s.variables)
  const speakers = useMemo(() => new Map(characters.map((c) => [c.id, c.name])), [characters])
  const titles = useMemo(() => new Map(chapters.map((c) => [c.id, c.title])), [chapters])
  const byId = useMemo(() => new Map(variables.map((v) => [v.id, v])), [variables])
  const columns = [
    { key: 'base', label: t('branch.base'), lines: detail.base },
    { key: 'main', label: t('branch.main'), lines: detail.main },
    { key: 'branch', label: t('branch.branchVersion'), lines: detail.branch }
  ] as const

  return (
    <div className="conflict-resolver">
      <div className="conflict-choice">
        <label>
          <input
            type="radio"
            name={name}
            checked={value === 'main'}
            onChange={() => onChange('main')}
          />
          {t('branch.chooseMain')}
        </label>
        <label>
          <input
            type="radio"
            name={name}
            checked={value === 'branch'}
            onChange={() => onChange('branch')}
          />
          {t('branch.chooseBranch')}
        </label>
      </div>
      <div className="conflict-columns">
        {columns.map((column) => (
          <div key={column.key} className={`conflict-column ${column.key}`}>
            <h5>{column.label}</h5>
            {column.lines.length === 0 && <p className="muted">{t('branch.noLines')}</p>}
            <ol className="conflict-lines">
              {column.lines.map((line) => {
                const info = describeLine(line, t, speakers, titles, byId)
                return (
                  <li key={line.id} className="conflict-line">
                    <span className="diff-meta">{info.kind}</span>
                    {info.text && <span>{info.text}</span>}
                  </li>
                )
              })}
            </ol>
          </div>
        ))}
      </div>
    </div>
  )
}
