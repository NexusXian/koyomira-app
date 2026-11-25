import { Plus, X } from 'lucide-react'
import type {
  Condition,
  ConditionOp,
  Effect,
  EffectOp,
  ID,
  Variable,
  VariableValue
} from '../../../shared/types'
import { useT } from '../stores/settings'
import { useWorkspace } from '../stores/workspace'
import { CONDITION_OPS, EFFECT_OPS, OP_SYMBOLS, defaultValueFor } from '../utils/branching'
import { NumberField } from './NumberField'

type Mode = 'condition' | 'effect'
type Rule<M extends Mode> = M extends 'condition' ? Condition : Effect

interface Props<M extends Mode> {
  mode: M
  rules: Rule<M>[] | undefined
  onChange(rules: Rule<M>[] | undefined): void
}

/** Edits a list of "variable op value" rows; conditions are ANDed, effects run in order. */
export function RuleEditor<M extends Mode>({
  mode,
  rules = [],
  onChange
}: Props<M>): React.JSX.Element {
  const t = useT()
  const variables = useWorkspace((s) => s.variables)
  const ops = (v: Variable | undefined): readonly (ConditionOp | EffectOp)[] =>
    (mode === 'condition' ? CONDITION_OPS : EFFECT_OPS)[v?.type ?? 'number']

  const commit = (next: Rule<M>[]): void => onChange(next.length ? next : undefined)
  const patch = (index: number, change: Partial<Rule<M>>): void =>
    commit(rules.map((r, i) => (i === index ? { ...r, ...change } : r)))

  const add = (): void => {
    const variable = variables[0]
    if (!variable) return
    commit([
      ...rules,
      {
        variableId: variable.id,
        op: ops(variable)[0],
        value: defaultValueFor(variable.type)
      } as Rule<M>
    ])
  }

  const changeVariable = (index: number, variableId: ID): void => {
    const variable = variables.find((v) => v.id === variableId)
    if (!variable) return
    const current = rules[index]
    const typeChanged = typeof current.value !== (variable.type === 'bool' ? 'boolean' : 'number')
    patch(index, {
      variableId,
      ...(typeChanged
        ? { op: ops(variable)[0], value: defaultValueFor(variable.type) }
        : ops(variable).includes(current.op)
          ? {}
          : { op: ops(variable)[0] })
    } as Partial<Rule<M>>)
  }

  return (
    <div className={`rule-editor ${mode}`}>
      {rules.map((rule, i) => {
        const variable = variables.find((v) => v.id === rule.variableId)
        return (
          <div key={i} className={`rule-row ${variable ? '' : 'broken'}`}>
            {mode === 'condition' && (
              <span className="rule-joiner">{t(i === 0 ? 'rule.if' : 'rule.and')}</span>
            )}
            <select
              value={variable ? rule.variableId : ''}
              aria-label={t('rule.variable')}
              onChange={(e) => changeVariable(i, e.target.value)}
            >
              {!variable && <option value="">{t('rule.deletedVariable')}</option>}
              {variables.map((v) => (
                <option key={v.id} value={v.id}>
                  {v.name}
                </option>
              ))}
            </select>
            <select
              className="rule-op"
              value={rule.op}
              aria-label={t('rule.operator')}
              onChange={(e) => patch(i, { op: e.target.value } as Partial<Rule<M>>)}
            >
              {ops(variable).map((op) => (
                <option key={op} value={op}>
                  {OP_SYMBOLS[op]}
                </option>
              ))}
            </select>
            <ValueInput
              value={rule.value}
              onChange={(value) => patch(i, { value } as Partial<Rule<M>>)}
            />
            <button
              type="button"
              className="icon-btn danger"
              title={t('rule.remove')}
              aria-label={t('rule.remove')}
              onClick={() => commit(rules.filter((_, j) => j !== i))}
            >
              <X />
            </button>
          </div>
        )
      })}
      {variables.length === 0 ? (
        <span className="rule-hint">{t('rule.noVariables')}</span>
      ) : (
        <button type="button" className="rule-add" onClick={add}>
          <Plus />
          {t(mode === 'condition' ? 'rule.addCondition' : 'rule.addEffect')}
        </button>
      )}
    </div>
  )
}

function ValueInput({
  value,
  onChange
}: {
  value: VariableValue
  onChange(value: VariableValue): void
}): React.JSX.Element {
  const t = useT()
  if (typeof value === 'boolean') {
    return (
      <select
        className="rule-value"
        value={String(value)}
        aria-label={t('rule.value')}
        onChange={(e) => onChange(e.target.value === 'true')}
      >
        <option value="true">{t('variable.true')}</option>
        <option value="false">{t('variable.false')}</option>
      </select>
    )
  }
  return (
    <NumberField
      className="rule-value"
      value={value}
      aria-label={t('rule.value')}
      onChange={onChange}
    />
  )
}
