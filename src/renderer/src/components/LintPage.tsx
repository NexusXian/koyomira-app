import {
  ChevronDown,
  ChevronRight,
  CircleAlert,
  CircleCheck,
  Eye,
  EyeOff,
  RefreshCw,
  Info,
  TriangleAlert,
  X
} from 'lucide-react'
import { useEffect, useMemo, useState } from 'react'
import type { IssueSeverity, ScriptIssue } from '../../../shared/types'
import type { MessageKey } from '../../../shared/messages'
import { useSettings, useT } from '../stores/settings'
import { useLint } from '../stores/lint'
import { useWorkspace } from '../stores/workspace'
import { RULE_DESCRIPTION, RULE_IDS, RULE_NAME, RULE_SEVERITY, type RuleId } from '../utils/lint'

const SEVERITY_KEY: Record<IssueSeverity, MessageKey> = {
  error: 'lint.severity.error',
  warning: 'lint.severity.warning',
  info: 'lint.severity.info'
}

const SEVERITY_ICON = { error: CircleAlert, warning: TriangleAlert, info: Info }

/** Static checks of the whole script: structure, text quality and consistency with the glossary. */
export function LintPage({
  onClose,
  onOpenScene
}: {
  onClose(): void
  onOpenScene(): void
}): React.JSX.Element {
  const t = useT()
  const language = useSettings((s) => s.settings.language)
  const { issues, report, checked, running, error, ignored, run, ignore, unignore, clearIgnored } =
    useLint()
  const chapters = useWorkspace((s) => s.chapters)
  const openChapter = useWorkspace((s) => s.openChapter)
  const requestFocusLine = useWorkspace((s) => s.requestFocusLine)
  const [collapsed, setCollapsed] = useState<Partial<Record<IssueSeverity, boolean>>>({
    info: true
  })
  const [showRules, setShowRules] = useState(false)
  const [showIgnored, setShowIgnored] = useState(false)
  const [showReport, setShowReport] = useState(false)

  // Messages follow the interface language, so a language change runs the checks again.
  useEffect(() => {
    void run()
  }, [run, language])

  const titles = useMemo(() => new Map(chapters.map((c) => [c.id, c.title])), [chapters])
  const groups = useMemo(
    () =>
      (['error', 'warning', 'info'] as const).map((severity) => ({
        severity,
        items: issues.filter((i) => i.severity === severity)
      })),
    [issues]
  )
  const counts = useMemo(() => {
    const out = new Map<string, number>()
    for (const i of issues) out.set(i.ruleId, (out.get(i.ruleId) ?? 0) + 1)
    return out
  }, [issues])

  const open = async (issue: ScriptIssue): Promise<void> => {
    if (!issue.chapterId) return
    await openChapter(issue.chapterId)
    if (issue.lineId) requestFocusLine(issue.lineId)
    onOpenScene()
  }

  return (
    <main className="editor lint-page" data-tour="lint-page">
      <div className="editor-head">
        <h2>{t('lint.title')}</h2>
        <span className="lint-counts">
          {groups.map((g) => (
            <span key={g.severity} className={`lint-count ${g.severity}`}>
              {g.items.length}
            </span>
          ))}
        </span>
        <button className="ghost" onClick={() => void run()} disabled={running}>
          <RefreshCw className={running ? 'spin' : ''} />
          {t('lint.rerun')}
        </button>
        <button className="ghost" onClick={() => setShowRules((v) => !v)} aria-expanded={showRules}>
          {showRules ? <ChevronDown /> : <ChevronRight />}
          {t('lint.rules')}
        </button>
        <button
          className="ghost"
          onClick={() => setShowReport((v) => !v)}
          aria-expanded={showReport}
        >
          {showReport ? <ChevronDown /> : <ChevronRight />}
          {t('continuity.title')}
        </button>
        {ignored.length > 0 && (
          <button
            className="ghost"
            onClick={() => setShowIgnored((v) => !v)}
            aria-pressed={showIgnored}
          >
            {showIgnored ? <EyeOff /> : <Eye />}
            {t('lint.ignoredCount', { n: ignored.length })}
          </button>
        )}
        <button className="ghost" onClick={onClose}>
          <X />
          {t('common.close')}
        </button>
      </div>
      {error && (
        <div className="error-bar" role="alert">
          {error}
        </div>
      )}
      {showRules && (
        <ul className="rule-list">
          {RULE_IDS.map((id) => (
            <li key={id}>
              {(() => {
                const Icon = SEVERITY_ICON[RULE_SEVERITY[id]]
                return <Icon className={RULE_SEVERITY[id]} />
              })()}
              <span className="rule-list-name">{t(RULE_NAME[id])}</span>
              <span className="rule-list-desc">{t(RULE_DESCRIPTION[id])}</span>
              <span className="rule-list-count">{counts.get(id) ?? 0}</span>
            </li>
          ))}
        </ul>
      )}
      {showIgnored && (
        <ul className="ignored-list">
          {ignored.map((key) => (
            <li key={key}>
              <span>{ignoredLabel(key, t)}</span>
              <button type="button" onClick={() => unignore(key)}>
                {t('lint.unignore')}
              </button>
            </li>
          ))}
          <li>
            <button type="button" className="ghost danger" onClick={clearIgnored}>
              {t('lint.clearIgnored')}
            </button>
          </li>
        </ul>
      )}
      {showReport && report && (
        <section className="continuity-report">
          <p className="muted">
            {t('continuity.scenesWithoutTime', { n: report.scenesWithoutTime })}
          </p>
          <ul className="continuity-list">
            {report.characters.map((character) => (
              <li key={character.characterId}>
                <strong>{character.name}</strong>
                <span>
                  {character.scenes > 0
                    ? t('continuity.range', {
                        first: character.firstScene,
                        last: character.lastScene
                      })
                    : t('continuity.never')}
                </span>
                <span className="muted-inline">
                  {t('continuity.counts', { scenes: character.scenes, lines: character.lines })}
                </span>
              </li>
            ))}
          </ul>
        </section>
      )}
      <div className="lint-body">
        {checked && !running && !error && issues.length === 0 && (
          <p className="muted lint-empty">
            <CircleCheck />
            {t('flow.noIssues')}
          </p>
        )}
        {groups.map((group) => {
          const Icon = SEVERITY_ICON[group.severity]
          const isCollapsed = Boolean(collapsed[group.severity])
          return (
            <section key={group.severity} className={`lint-group ${group.severity}`}>
              {group.items.length > 0 && (
                <button
                  type="button"
                  className="lint-group-title"
                  aria-expanded={!isCollapsed}
                  onClick={() => setCollapsed((c) => ({ ...c, [group.severity]: !isCollapsed }))}
                >
                  {isCollapsed ? <ChevronRight /> : <ChevronDown />}
                  <Icon />
                  {t(SEVERITY_KEY[group.severity])}
                  <span className="muted-inline">{group.items.length}</span>
                </button>
              )}
              {!isCollapsed && (
                <ul className="issue-list">
                  {group.items.map((issue) => (
                    <li key={issue.id} className={`issue-row ${group.severity}`}>
                      <button
                        type="button"
                        className="issue-main"
                        disabled={!issue.chapterId}
                        onClick={() => void open(issue)}
                        title={issue.chapterId ? t('lint.goTo') : undefined}
                      >
                        <span className="issue-scene">
                          {issue.chapterId
                            ? (titles.get(issue.chapterId) ?? '?')
                            : t('lint.projectLevel')}
                        </span>
                        <span className="issue-text">{issue.message}</span>
                        {issue.suggestion && (
                          <span className="issue-suggestion">{issue.suggestion}</span>
                        )}
                      </button>
                      <button
                        type="button"
                        className="icon-btn"
                        title={t('lint.ignore')}
                        aria-label={t('lint.ignore')}
                        onClick={() => ignore(issue)}
                      >
                        <EyeOff />
                      </button>
                    </li>
                  ))}
                </ul>
              )}
            </section>
          )
        })}
      </div>
    </main>
  )
}

/** A readable name for a stored ignore key: the rule, then where it is. */
function ignoredLabel(key: string, t: (key: MessageKey) => string): string {
  const ruleId = key.split('|')[0] as RuleId
  return ruleId in RULE_NAME ? t(RULE_NAME[ruleId]) : ruleId
}
