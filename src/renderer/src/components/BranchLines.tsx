import { useState } from 'react'
import {
  ArrowDown,
  ArrowUp,
  ChevronDown,
  ChevronRight,
  Plus,
  SlidersHorizontal,
  X
} from 'lucide-react'
import type { ChoiceOption, ScriptLineDraft } from '../../../shared/types'
import { useT } from '../stores/settings'
import { useWorkspace } from '../stores/workspace'
import { formatRule, newOption } from '../utils/branching'
import { RuleEditor } from './RuleEditor'
import { ScenePicker } from './ScenePicker'

interface LineProps {
  line: ScriptLineDraft
  onChange(patch: Partial<ScriptLineDraft>): void
}

/** A menu of options; each option can require conditions, change variables and jump to a scene. */
export function ChoiceLine({ line, onChange }: LineProps): React.JSX.Element {
  const t = useT()
  const options = line.options ?? []
  const setOptions = (next: ChoiceOption[]): void => onChange({ options: next })
  const patch = (index: number, change: Partial<ChoiceOption>): void =>
    setOptions(options.map((o, i) => (i === index ? { ...o, ...change } : o)))
  const move = (index: number, dir: -1 | 1): void => {
    const next = [...options]
    const [o] = next.splice(index, 1)
    next.splice(index + dir, 0, o)
    setOptions(next)
  }

  return (
    <div className="branch-body choice-body">
      <input
        className="choice-prompt"
        value={line.content}
        placeholder={t('choice.promptPlaceholder')}
        onChange={(e) => onChange({ content: e.target.value })}
      />
      <ol className="choice-options">
        {options.map((option, i) => (
          <OptionRow
            key={option.id}
            index={i}
            option={option}
            isFirst={i === 0}
            isLast={i === options.length - 1}
            onChange={(change) => patch(i, change)}
            onMove={(dir) => move(i, dir)}
            onRemove={() => setOptions(options.filter((_, j) => j !== i))}
          />
        ))}
      </ol>
      <button
        type="button"
        className="choice-add"
        onClick={() => setOptions([...options, newOption()])}
      >
        <Plus />
        {t('choice.addOption')}
      </button>
    </div>
  )
}

interface OptionProps {
  index: number
  option: ChoiceOption
  isFirst: boolean
  isLast: boolean
  onChange(change: Partial<ChoiceOption>): void
  onMove(dir: -1 | 1): void
  onRemove(): void
}

function OptionRow({
  index,
  option,
  isFirst,
  isLast,
  onChange,
  onMove,
  onRemove
}: OptionProps): React.JSX.Element {
  const t = useT()
  const variables = useWorkspace((s) => s.variables)
  const ruleCount = (option.conditions?.length ?? 0) + (option.effects?.length ?? 0)
  const [open, setOpen] = useState(false)
  const byId = new Map(variables.map((v) => [v.id, v]))
  const boolLabel = (v: boolean): string => t(v ? 'variable.true' : 'variable.false')

  return (
    <li className="choice-option">
      <div className="option-main">
        <span className="option-index">{index + 1}</span>
        <input
          className="option-text"
          value={option.text}
          placeholder={t('choice.optionPlaceholder')}
          onChange={(e) => onChange({ text: e.target.value })}
        />
        <ScenePicker
          value={option.targetChapterId}
          onChange={(targetChapterId) => onChange({ targetChapterId })}
          emptyLabel={t('choice.continueHere')}
          ariaLabel={t('choice.target')}
        />
        <span className="option-actions">
          <button
            type="button"
            className={`icon-btn ${open || ruleCount ? 'active' : ''}`}
            title={t('choice.rules')}
            aria-label={t('choice.rules')}
            aria-expanded={open}
            onClick={() => setOpen((o) => !o)}
          >
            <SlidersHorizontal />
            {ruleCount > 0 && <span className="count">{ruleCount}</span>}
          </button>
          <button
            type="button"
            className="icon-btn"
            disabled={isFirst}
            title={t('tree.moveUp')}
            aria-label={t('tree.moveUp')}
            onClick={() => onMove(-1)}
          >
            <ArrowUp />
          </button>
          <button
            type="button"
            className="icon-btn"
            disabled={isLast}
            title={t('tree.moveDown')}
            aria-label={t('tree.moveDown')}
            onClick={() => onMove(1)}
          >
            <ArrowDown />
          </button>
          <button
            type="button"
            className="icon-btn danger"
            title={t('choice.removeOption')}
            aria-label={t('choice.removeOption')}
            onClick={onRemove}
          >
            <X />
          </button>
        </span>
      </div>
      {!open && ruleCount > 0 && (
        <button type="button" className="rule-summary" onClick={() => setOpen(true)}>
          {option.conditions?.map((r, i) => (
            <span key={`c${i}`} className="rule-chip condition">
              {formatRule(r, byId, boolLabel)}
            </span>
          ))}
          {option.effects?.map((r, i) => (
            <span key={`e${i}`} className="rule-chip effect">
              {formatRule(r, byId, boolLabel)}
            </span>
          ))}
        </button>
      )}
      {open && (
        <div className="option-rules">
          <div className="rule-section">
            <span className="rule-section-title">{t('choice.showWhen')}</span>
            <RuleEditor
              mode="condition"
              rules={option.conditions}
              onChange={(conditions) => onChange({ conditions })}
            />
          </div>
          <div className="rule-section">
            <span className="rule-section-title">{t('choice.onPick')}</span>
            <RuleEditor
              mode="effect"
              rules={option.effects}
              onChange={(effects) => onChange({ effects })}
            />
          </div>
          <input
            className="option-note"
            value={option.conditionNote ?? ''}
            placeholder={t('choice.notePlaceholder')}
            onChange={(e) => onChange({ conditionNote: e.target.value || undefined })}
          />
        </div>
      )}
    </li>
  )
}

/** Goes to another scene, always or only when its conditions hold. */
export function JumpLine({ line, onChange }: LineProps): React.JSX.Element {
  const t = useT()
  const conditional = Boolean(line.conditions?.length)
  const [open, setOpen] = useState(conditional)
  return (
    <div className="branch-body jump-body">
      <div className="jump-main">
        <ScenePicker
          value={line.jumpTargetChapterId}
          onChange={(jumpTargetChapterId) => onChange({ jumpTargetChapterId })}
          emptyLabel={t('jump.pickTarget')}
          ariaLabel={t('jump.target')}
        />
        <button
          type="button"
          className={`jump-mode ${conditional ? 'conditional' : ''}`}
          onClick={() => setOpen((o) => !o)}
          aria-expanded={open}
        >
          {open ? <ChevronDown /> : <ChevronRight />}
          {t(conditional ? 'jump.conditional' : 'jump.always')}
        </button>
        <input
          className="jump-note"
          value={line.jumpNote ?? ''}
          placeholder={t('jump.notePlaceholder')}
          onChange={(e) => onChange({ jumpNote: e.target.value || undefined })}
        />
      </div>
      {open && (
        <RuleEditor
          mode="condition"
          rules={line.conditions}
          onChange={(conditions) => onChange({ conditions })}
        />
      )}
    </div>
  )
}

/** Changes variables when the story reaches this point. */
export function SetLine({ line, onChange }: LineProps): React.JSX.Element {
  return (
    <div className="branch-body set-body">
      <RuleEditor
        mode="effect"
        rules={line.effects}
        onChange={(effects) => onChange({ effects })}
      />
    </div>
  )
}
