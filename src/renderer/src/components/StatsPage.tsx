import { useEffect, useMemo, useState } from 'react'
import { BarChart3, RefreshCw, X } from 'lucide-react'
import type { Project, SceneStat, WritingGoals } from '../../../shared/types'
import { useSettings, useT } from '../stores/settings'
import { useStats } from '../stores/stats'
import { useWorkspace } from '../stores/workspace'
import { Avatar } from './Avatar'

/** Word counts, speaking share per character, progress against goals and the daily trend. */
export function StatsPage({ onClose }: { onClose(): void }): React.JSX.Element {
  const t = useT()
  const language = useSettings((s) => s.settings.language)
  const projectId = useWorkspace((s) => s.activeProjectId)
  const project = useWorkspace((s) => s.projects.find((p) => p.id === s.activeProjectId))
  const characters = useWorkspace((s) => s.characters)
  const openChapter = useWorkspace((s) => s.openChapter)
  const { overview, daily, loading, load } = useStats()

  useEffect(() => {
    if (projectId) void load(projectId)
  }, [projectId, load])

  const charactersById = useMemo(() => new Map(characters.map((c) => [c.id, c])), [characters])
  const sceneGroups = useMemo(() => {
    const groups = new Map<
      string,
      { title: string; scenes: SceneStat[]; words: number; target: number | null }
    >()
    for (const s of overview?.scenes ?? []) {
      const g = groups.get(s.chapterTitle) ?? {
        title: s.chapterTitle,
        scenes: [],
        words: 0,
        target: null
      }
      g.scenes.push(s)
      g.words += s.words
      if (s.targetWords !== null) g.target = (g.target ?? 0) + s.targetWords
      groups.set(s.chapterTitle, g)
    }
    return [...groups.values()]
  }, [overview])
  const trend = useMemo(() => {
    const max = Math.max(1, ...daily.map((d) => d.words))
    return daily.map((d) => ({ ...d, height: Math.round((d.words / max) * 100) }))
  }, [daily])
  const trendTotal = daily.reduce((n, d) => n + d.words, 0)
  const maxShare = Math.max(1, ...(overview?.characters ?? []).map((c) => c.share))

  const tile = (label: string, value: number | undefined): React.JSX.Element => (
    <div className="stat-tile">
      <span className="stat-value">{value?.toLocaleString(language) ?? '–'}</span>
      <span className="stat-label">{label}</span>
    </div>
  )

  return (
    <main className="editor stats-page" data-tour="stats-page">
      <div className="editor-head">
        <h2>{t('stats.title')}</h2>
        {project && <span className="outline-project"> · {project.title}</span>}
        <button
          className="ghost"
          onClick={() => projectId && void load(projectId)}
          disabled={loading}
        >
          <RefreshCw />
          {t('stats.refresh')}
        </button>
        <button className="ghost" onClick={onClose}>
          <X />
          {t('common.close')}
        </button>
      </div>
      {project && (
        <Goals
          key={project.id}
          project={project}
          today={overview?.today ?? 0}
          words={overview?.project.words ?? 0}
        />
      )}
      {overview && (
        <>
          <div className="stat-tiles">
            {tile(t('stats.words'), overview.project.words)}
            {tile(t('kind.chapter'), overview.project.chapters)}
            {tile(t('kind.scene'), overview.project.scenes)}
            {tile(t('stats.lines'), overview.project.lines)}
            {tile(t('stats.characters'), overview.project.characters)}
            {tile(t('stats.variables'), overview.project.variables)}
            {tile(t('stats.options'), overview.project.options)}
            {tile(t('stats.endings'), overview.project.endings)}
          </div>

          <section className="stats-section">
            <h3>{t('stats.characters')}</h3>
            {overview.characters.length === 0 && <p className="muted">{t('stats.noDialogue')}</p>}
            <ul className="stat-rows">
              {overview.characters.map((c) => {
                const character = charactersById.get(c.characterId)
                return (
                  <li key={c.characterId} className="stat-row">
                    {character && (
                      <>
                        <Avatar character={character} size="small" />
                        <span className="stat-row-name">{character.name}</span>
                      </>
                    )}
                    <span className="stat-bar" aria-hidden>
                      <span
                        style={{
                          width: `${Math.round((c.share / maxShare) * 100)}%`,
                          background: character?.color
                        }}
                      />
                    </span>
                    <span className="stat-num">{t('common.words', { n: c.words })}</span>
                    <span className="stat-num muted-inline">
                      {t('stats.linesCount', { n: c.lines })}
                    </span>
                    <span className="stat-num muted-inline">
                      {t('stats.scenesCount', { n: c.scenes })}
                    </span>
                    <span className="stat-num">{Math.round(c.share * 100)}%</span>
                  </li>
                )
              })}
            </ul>
          </section>

          <section className="stats-section">
            <h3>{t('stats.scenes')}</h3>
            {sceneGroups.map((g) => (
              <div key={g.title} className="stat-group">
                <div className="stat-group-title">
                  <span>{g.title || t('board.rootScenes')}</span>
                  <span className="muted-inline">
                    {t('common.words', { n: g.words })}
                    {g.target !== null && ` / ${t('common.words', { n: g.target })}`}
                  </span>
                </div>
                <ul className="stat-rows">
                  {g.scenes.map((s) => (
                    <li key={s.sceneId} className="stat-row">
                      <button
                        type="button"
                        className="stat-row-name link"
                        onClick={() => void openChapter(s.sceneId)}
                        title={t('tree.open')}
                      >
                        <span className={`status-dot ${s.status}`} />
                        {s.title}
                      </button>
                      <span className="stat-bar" aria-hidden>
                        <span
                          style={{
                            width: `${s.targetWords ? Math.min(100, Math.round((s.words / s.targetWords) * 100)) : 0}%`
                          }}
                        />
                      </span>
                      <span className="stat-num">{t('common.words', { n: s.words })}</span>
                      <span className="stat-num muted-inline">
                        {s.targetWords ? t('stats.targetOf', { n: s.targetWords }) : '—'}
                      </span>
                    </li>
                  ))}
                </ul>
              </div>
            ))}
          </section>

          <section className="stats-section">
            <h3>
              <BarChart3 />
              {t('stats.trend')}
              <span className="muted-inline">
                {t('stats.trendTotal', { n: trendTotal, days: daily.length })}
              </span>
            </h3>
            <div className="trend" role="img" aria-label={t('stats.trend')}>
              {trend.map((d) => (
                <span
                  key={d.date}
                  className="trend-bar"
                  title={`${d.date} · ${t('common.words', { n: d.words })}`}
                >
                  <span className="trend-fill" style={{ height: `${d.height}%` }} />
                  {d.date.slice(5)}
                </span>
              ))}
            </div>
          </section>
        </>
      )}
    </main>
  )
}

/** Project and daily word goals; saved when a field is left. */
function Goals({
  project,
  today,
  words
}: {
  project: Project
  today: number
  words: number
}): React.JSX.Element {
  const t = useT()
  const setGoals = useWorkspace((s) => s.setGoals)
  const [target, setTarget] = useState(project.targetWords?.toString() ?? '')
  const [daily, setDaily] = useState(project.dailyGoal?.toString() ?? '')

  const parse = (text: string): number | null => {
    const n = Math.floor(Number(text))
    return text.trim() === '' || !Number.isFinite(n) || n < 0 ? null : n
  }
  const commit = (patch: Partial<WritingGoals>): void => {
    void setGoals({
      targetWords: patch.targetWords ?? project.targetWords,
      dailyGoal: patch.dailyGoal ?? project.dailyGoal
    })
  }
  const goal = (
    label: string,
    value: string,
    done: number,
    onChange: (v: string) => void,
    onBlur: () => void
  ): React.JSX.Element => {
    const n = parse(value)
    const pct = n ? Math.min(100, Math.round((done / n) * 100)) : 0
    return (
      <label className="goal">
        <span>{label}</span>
        <span className="goal-progress">
          <span className="scene-progress-bar">
            <span style={{ width: `${pct}%` }} />
          </span>
          <span className="muted-inline">
            {t('common.words', { n: done })}
            {n ? ` / ${t('common.words', { n })} · ${pct}%` : ''}
          </span>
        </span>
        <input
          value={value}
          inputMode="numeric"
          placeholder={t('stats.noGoal')}
          onChange={(e) => onChange(e.target.value)}
          onBlur={onBlur}
          onKeyDown={(e) => e.key === 'Enter' && e.currentTarget.blur()}
        />
      </label>
    )
  }

  return (
    <section className="goals">
      {goal(t('stats.projectGoal'), target, words, setTarget, () => {
        const n = parse(target)
        setTarget(n === null ? '' : String(n))
        if (n !== project.targetWords) commit({ targetWords: n })
      })}
      {goal(t('stats.dailyGoal'), daily, today, setDaily, () => {
        const n = parse(daily)
        setDaily(n === null ? '' : String(n))
        if (n !== project.dailyGoal) commit({ dailyGoal: n })
      })}
    </section>
  )
}
