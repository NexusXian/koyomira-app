import {
  ArrowLeft,
  ArrowUp,
  Loader2,
  MessageSquareText,
  Play,
  RefreshCw,
  Sparkles,
  Trash2,
  X
} from 'lucide-react'
import { useEffect, useMemo, useRef, useState } from 'react'
import type { ID } from '../../../../shared/types'
import { Avatar } from '../../components/Avatar'
import { useSettings, useT } from '../../stores/settings'
import { useWorkspace } from '../../stores/workspace'
import { AIRoleSelector } from '../components/AIRoleSelector'
import { AIMarkdown } from '../components/AIMarkdown'
import { formatTime } from '../format'
import { AI_ROLE_FUNCTIONS } from '../meta'
import { useAI } from '../store'
import type { AIRoleFunctionId, AIRoleReport, AIProjectData } from '../types'

interface SimulationMessage {
  id: string
  role: 'user' | 'character'
  characterId?: ID
  content: string
  createdAt: string
}

export function AIRoleAnalysisPage({
  data,
  onOpenCharacter
}: {
  data: AIProjectData
  onOpenCharacter(id: ID): void
}): React.JSX.Element {
  const t = useT()
  const language = useSettings((s) => s.settings.language)
  const roleIds = useAI((s) => s.roleIds)
  const toggleRole = useAI((s) => s.toggleRole)
  const setRoleIds = useAI((s) => s.setRoleIds)
  const clearRoles = useAI((s) => s.clearRoles)
  const [report, setReport] = useState<AIRoleReport | null>(null)
  const [reportFn, setReportFn] = useState<AIRoleFunctionId | null>(null)
  const [running, setRunning] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [simSetup, setSimSetup] = useState(false)
  const [simActive, setSimActive] = useState(false)
  const [simSceneId, setSimSceneId] = useState<ID | null>(null)
  const [simBackground, setSimBackground] = useState('')
  const [simSpeakerId, setSimSpeakerId] = useState<ID | null>(null)
  const [simMessages, setSimMessages] = useState<SimulationMessage[]>([])
  const [simInput, setSimInput] = useState('')
  const [simSending, setSimSending] = useState(false)
  const [simError, setSimError] = useState<string | null>(null)
  const simScrollRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    const element = simScrollRef.current
    if (element) element.scrollTop = element.scrollHeight
  }, [simMessages.length, simSending])

  const selected = useMemo(
    () => data.characters.filter((character) => roleIds.includes(character.id)),
    [data.characters, roleIds]
  )
  const resetReport = (): void => {
    setReport(null)
    setReportFn(null)
    setError(null)
  }

  const selectRole = (id: ID): void => {
    resetReport()
    toggleRole(id)
  }

  const selectAllRoles = (ids: ID[]): void => {
    resetReport()
    setRoleIds([...new Set([...roleIds, ...ids])])
  }

  const clearRoleSelection = (): void => {
    resetReport()
    clearRoles()
  }

  const run = async (fnId: AIRoleFunctionId): Promise<void> => {
    if (running) return
    if (selected.length === 0) {
      setError(t('ai.role.noSelected'))
      return
    }
    if (fnId === 'simulation') {
      setSimSetup(true)
      setSimActive(false)
      setSimMessages([])
      setSimError(null)
      setSimSceneId(data.activeSceneId ?? data.scenes[0]?.id ?? null)
      setSimSpeakerId(selected[0]?.id ?? null)
      setSimBackground('')
      return
    }
    setRunning(true)
    setReportFn(fnId)
    setError(null)
    try {
      await useWorkspace.getState().flush()
      const context = [
        ...(data.project ? [{ type: 'project' as const, targetId: data.project.id }] : []),
        ...selected.map((character) => ({
          type: 'character' as const,
          targetId: character.id
        })),
        ...data.scenes.map((scene) => ({ type: 'scene' as const, targetId: scene.id }))
      ]
      const result = await window.api.ai.roleReport({
        roleFunction: fnId,
        context: context.slice(0, 200),
        feature: 'character-analysis'
      })
      if (!result.ok) throw new Error(result.error.message)
      setReport({ ...result.report, createdAt: new Date().toISOString() })
    } catch (err) {
      setError(err instanceof Error ? err.message : t('ai.role.error'))
    } finally {
      setRunning(false)
    }
  }

  const startSimulation = (): void => {
    if (selected.length === 0) {
      setSimError(t('ai.role.sim.startHint'))
      return
    }
    setSimSpeakerId((current) => current ?? selected[0]?.id ?? null)
    setSimMessages([])
    setSimError(null)
    setSimSetup(false)
    setSimActive(true)
  }

  const speaker = selected.find((character) => character.id === simSpeakerId) ?? selected[0]
  const simScene = data.scenes.find((scene) => scene.id === simSceneId) ?? null

  const sendSimulation = async (): Promise<void> => {
    const text = simInput.trim()
    if (!text || simSending || !speaker) return
    const userMessage: SimulationMessage = {
      id: crypto.randomUUID(),
      role: 'user',
      content: text,
      createdAt: new Date().toISOString()
    }
    setSimMessages((current) => [...current, userMessage])
    setSimInput('')
    setSimSending(true)
    setSimError(null)
    try {
      if (!data.project) throw new Error(t('ai.noProject'))
      await useWorkspace.getState().flush()
      const context = [
        { type: 'project' as const, targetId: data.project.id },
        { type: 'character' as const, targetId: speaker.id },
        ...selected
          .filter((character) => character.id !== speaker.id)
          .map((character) => ({ type: 'character' as const, targetId: character.id })),
        ...(simSceneId ? [{ type: 'scene' as const, targetId: simSceneId }] : [])
      ]
      const history = [...simMessages, userMessage].map((message) => ({
        role: message.role === 'user' ? ('user' as const) : ('assistant' as const),
        content: message.content
      }))
      const result = await window.api.ai.generate({
        messages: history,
        context: context.slice(0, 200),
        feature: 'roleplay',
        task: 'roleplay',
        taskOptions: {
          characterId: speaker.id,
          instruction: simBackground.trim() || undefined
        }
      })
      if (!result.ok) throw new Error(result.error.message)
      const content = result.text.trim()
      setSimMessages((current) => [
        ...current,
        {
          id: crypto.randomUUID(),
          role: 'character',
          characterId: speaker.id,
          content,
          createdAt: new Date().toISOString()
        }
      ])
    } catch (err) {
      setSimError(err instanceof Error ? err.message : t('ai.role.sim.error'))
    } finally {
      setSimSending(false)
    }
  }

  const endSimulation = (): void => {
    setSimActive(false)
    setSimSetup(false)
    setSimMessages([])
    setSimInput('')
    setSimError(null)
  }

  const simKeyDown = (event: React.KeyboardEvent<HTMLTextAreaElement>): void => {
    if (event.key !== 'Enter' || event.shiftKey || event.nativeEvent.isComposing) return
    event.preventDefault()
    void sendSimulation()
  }

  return (
    <main className="ai-page ai-roles-page">
      <p className="ai-page-intro ai-roles-intro">{t('ai.role.intro')}</p>
      <div className="ai-role-layout">
        <AIRoleSelector
          characters={data.characters}
          selectedIds={roleIds}
          onToggle={selectRole}
          onSelectAll={selectAllRoles}
          onClear={clearRoleSelection}
          onOpenCharacter={onOpenCharacter}
        />

        <div className="ai-role-main">
          {simActive ? (
            <section className="ai-role-sim">
              <header className="ai-role-sim-head">
                <button type="button" className="ghost" onClick={endSimulation}>
                  <ArrowLeft />
                  {t('ai.role.sim.end')}
                </button>
                <div>
                  <h3>{t('ai.role.sim.title')}</h3>
                  <span className="muted-inline">
                    {simScene?.title ?? t('ai.role.sim.noScene')}
                  </span>
                </div>
              </header>
              {selected.length > 1 && (
                <div className="ai-role-speakers">
                  <span>{t('ai.role.sim.speaker')}</span>
                  {selected.map((character) => (
                    <button
                      key={character.id}
                      type="button"
                      className={`ai-role-speaker ${
                        speaker?.id === character.id ? 'selected' : ''
                      }`}
                      onClick={() => setSimSpeakerId(character.id)}
                    >
                      <Avatar character={character} size="small" />
                      {character.name}
                    </button>
                  ))}
                </div>
              )}
              <div className="ai-role-sim-scroll" ref={simScrollRef}>
                {simMessages.length === 0 && (
                  <div className="ai-empty-block">
                    <MessageSquareText />
                    <p>{t('ai.role.sim.intro')}</p>
                    {simBackground && <small>{simBackground}</small>}
                  </div>
                )}
                {simMessages.map((message) => {
                  const character = data.characters.find((item) => item.id === message.characterId)
                  return (
                    <article
                      key={message.id}
                      className={`ai-message ${message.role === 'user' ? 'user' : 'assistant'}`}
                    >
                      <span
                        className={`ai-message-avatar ${
                          message.role === 'user' ? 'user' : 'assistant'
                        }`}
                        aria-hidden
                      >
                        {character ? (
                          <Avatar character={character} size="small" />
                        ) : (
                          <MessageSquareText />
                        )}
                      </span>
                      <div className="ai-message-body">
                        <div className="ai-message-meta">
                          <span>
                            {message.role === 'user'
                              ? t('ai.role.sim.you')
                              : (character?.name ?? t('ai.chat.assistant'))}
                          </span>
                          <time>{formatTime(message.createdAt, language)}</time>
                        </div>
                        <div className="ai-message-bubble complete">
                          {message.role === 'user' ? (
                            message.content
                          ) : (
                            <AIMarkdown content={message.content} />
                          )}
                        </div>
                      </div>
                    </article>
                  )
                })}
                {simSending && (
                  <p className="muted ai-sim-thinking">
                    <Loader2 className="spin" />
                    {t('ai.chat.thinking')}
                  </p>
                )}
                {simError && (
                  <div className="ai-inline-error" role="alert">
                    {simError}
                  </div>
                )}
              </div>
              <div className="ai-sim-input">
                <textarea
                  value={simInput}
                  rows={2}
                  placeholder={t('ai.role.sim.inputPlaceholder')}
                  aria-label={t('ai.role.sim.inputPlaceholder')}
                  onChange={(event) => setSimInput(event.target.value)}
                  onKeyDown={simKeyDown}
                />
                <button
                  type="button"
                  className="primary"
                  disabled={!simInput.trim() || simSending || !speaker}
                  onClick={() => void sendSimulation()}
                >
                  <ArrowUp />
                  {t('ai.role.sim.send')}
                </button>
              </div>
              <p className="form-hint">{t('ai.role.sim.note')}</p>
            </section>
          ) : simSetup ? (
            <section className="ai-role-setup">
              <header className="ai-role-sim-head">
                <button type="button" className="ghost" onClick={() => setSimSetup(false)}>
                  <ArrowLeft />
                  {t('ai.role.functions')}
                </button>
                <div>
                  <h3>{t('ai.role.sim.title')}</h3>
                  <span className="muted-inline">{t('ai.role.sim.intro')}</span>
                </div>
              </header>
              <label className="ai-role-field">
                <span>{t('ai.role.sim.scene')}</span>
                <select
                  value={simSceneId ?? ''}
                  onChange={(event) => setSimSceneId(event.target.value || null)}
                >
                  <option value="">{t('ai.role.sim.noScene')}</option>
                  {data.scenes.map((scene) => (
                    <option key={scene.id} value={scene.id}>
                      {scene.title}
                    </option>
                  ))}
                </select>
              </label>
              <label className="ai-role-field">
                <span>{t('ai.role.sim.background')}</span>
                <textarea
                  value={simBackground}
                  rows={4}
                  maxLength={2000}
                  placeholder={t('ai.role.sim.backgroundPlaceholder')}
                  onChange={(event) => setSimBackground(event.target.value)}
                />
              </label>
              <div className="ai-role-field">
                <span>{t('ai.role.sim.speaker')}</span>
                <div className="ai-role-speakers">
                  {selected.map((character) => (
                    <button
                      key={character.id}
                      type="button"
                      className={`ai-role-speaker ${
                        speaker?.id === character.id ? 'selected' : ''
                      }`}
                      onClick={() => setSimSpeakerId(character.id)}
                    >
                      <Avatar character={character} size="small" />
                      {character.name}
                    </button>
                  ))}
                </div>
              </div>
              {simError && (
                <div className="ai-inline-error" role="alert">
                  {simError}
                </div>
              )}
              <div className="row-actions">
                <button
                  type="button"
                  className="primary"
                  disabled={selected.length === 0}
                  onClick={startSimulation}
                >
                  <Play />
                  {t('ai.role.sim.start')}
                </button>
                <button type="button" className="ghost" onClick={endSimulation}>
                  <X />
                  {t('common.cancel')}
                </button>
              </div>
              <p className="form-hint">{t('ai.role.sim.note')}</p>
            </section>
          ) : (
            <>
              <div className="ai-role-functions">
                <div className="ai-role-functions-head">
                  <h3>{t('ai.role.functions')}</h3>
                  {selected.length === 0 && (
                    <span className="muted-inline">{t('ai.role.noSelected')}</span>
                  )}
                </div>
                <div className="ai-role-function-grid">
                  {AI_ROLE_FUNCTIONS.map((fn) => {
                    const Icon = fn.icon
                    const active = reportFn === fn.id
                    return (
                      <button
                        key={fn.id}
                        type="button"
                        className={`ai-role-function ${active ? 'active' : ''}`}
                        disabled={running || selected.length === 0}
                        onClick={() => void run(fn.id)}
                      >
                        <span className="ai-role-function-icon">
                          <Icon />
                        </span>
                        <span>
                          <strong>{t(fn.nameKey)}</strong>
                          <small>{t(fn.descKey)}</small>
                        </span>
                        {running && active ? <Loader2 className="spin" /> : <Sparkles />}
                      </button>
                    )
                  })}
                </div>
              </div>

              {running && (
                <div className="ai-analysis-running">
                  <Loader2 className="spin" />
                  {t('ai.role.running')}
                </div>
              )}
              {error && (
                <div className="ai-inline-error" role="alert">
                  {error}
                  {reportFn && (
                    <button type="button" onClick={() => void run(reportFn)}>
                      <RefreshCw />
                      {t('ai.common.retry')}
                    </button>
                  )}
                </div>
              )}
              {!running && report && (
                <article className="ai-role-report">
                  <header>
                    <div>
                      <h3>{report.title}</h3>
                      <span className="muted-inline">
                        {t('ai.role.generatedFor', { n: selected.length })}
                      </span>
                    </div>
                    <div className="row-actions always">
                      <button
                        type="button"
                        className="ghost"
                        disabled={running || !reportFn}
                        onClick={() => reportFn && void run(reportFn)}
                      >
                        <RefreshCw />
                        {t('ai.analysis.rerun')}
                      </button>
                      <button type="button" className="ghost" onClick={() => setReport(null)}>
                        <Trash2 />
                        {t('ai.role.clearReport')}
                      </button>
                    </div>
                  </header>
                  <section className="ai-role-report-summary">
                    <h4>{t('ai.role.reportSummary')}</h4>
                    <p>{report.summary}</p>
                  </section>
                  {report.sections.map((section, index) => (
                    <section key={index} className="ai-role-report-section">
                      <h4>{section.title}</h4>
                      <p>{section.body}</p>
                      {section.bullets && (
                        <ul>
                          {section.bullets.map((bullet, bulletIndex) => (
                            <li key={bulletIndex}>{bullet}</li>
                          ))}
                        </ul>
                      )}
                    </section>
                  ))}
                </article>
              )}
              {!running && !report && !error && (
                <div className="ai-empty-block ai-role-report-empty">
                  <Sparkles />
                  <p>{t('ai.role.reportEmpty')}</p>
                  <small>{t('ai.role.intro')}</small>
                </div>
              )}
            </>
          )}
        </div>
      </div>
    </main>
  )
}
