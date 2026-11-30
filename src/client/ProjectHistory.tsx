/** Project selection and saved runs for the active Harness profile. */
import { Button, Input } from '@deepseek-ai/dsh-client-ui-primitives'
import type { PropsLocale } from '@deepseek-ai/dsh-client-ui-slots'
import { useEffect, useId, useState, type FormEvent, type ReactNode } from 'react'
import { resolveOfficialDomains } from '../domains.ts'
import { DEFAULT_PROJECT_ID, PROVIDERS, type GeoProject, type HistoryPage, type RunId,
  type RunState, type RunSummary, type SearchError, type SearchRun } from '../types.ts'
import { ApiError, createProject, deleteProject, history, projects, renameProject, savedRun, saveOfficialDomains } from './api.ts'
import { ExposureResults } from './ExposureResults.tsx'
import { runStateLabels } from './locales.ts'
import { ProviderLogo } from './ProviderLogo.tsx'
import { ProjectPicker } from './ProjectPicker.tsx'
import { GeoModal as Modal } from './GeoModal.tsx'
import { GeoIcon } from './GeoIcon.tsx'

function runState(run: RunSummary): RunState {
  if (run.state) return run.state
  const providerCount = run.scope === 'all' ? PROVIDERS.length : 1
  if (run.failureCount >= providerCount) return 'failed'
  if (run.failureCount > 0) return 'partial'
  return run.resultCount > 0 ? 'succeeded' : 'empty'
}

type ProjectAction = 'domains' | 'rename' | 'delete'
type ProjectEditor = { kind: 'new' } | { kind: ProjectAction; target: GeoProject }

/** Manage projects and open search history from the workbench header.
 * @param props - Current project and navigation callbacks.
 * @returns Project controls, editors, and deletion confirmation.
 */
export function ProjectMenu({ t, project, selectProject, updateProject, historyOpen, toggleHistory }: PropsLocale<'yuanbao-search'> & {
  project: GeoProject; selectProject: (project: GeoProject) => void; updateProject: (project: GeoProject) => void
  historyOpen: boolean; toggleHistory: () => void
}): ReactNode {
  const [list, setList] = useState<GeoProject[]>()
  const [loadAttempt, setLoadAttempt] = useState(0)
  const [editor, setEditor] = useState<ProjectEditor>()
  const [pending, setPending] = useState(false)
  const [error, setError] = useState<SearchError>()
  const formId = useId()
  useEffect(() => {
    const controller = new AbortController()
    void projects(controller.signal).then(result => {
      if (controller.signal.aborted) return
      setList(result)
      const defaultProject = result.find(item => item.id === DEFAULT_PROJECT_ID)
      if (defaultProject) selectProject(defaultProject)
    }, reason => {
      if (!controller.signal.aborted) setError(reason instanceof ApiError ? reason.code : 'historyUnavailable')
    })
    return () => { controller.abort() }
  }, [loadAttempt, selectProject])
  function openEditor(next: ProjectEditor | undefined): void {
    setEditor(next)
    setError(undefined)
  }

  async function save(event: FormEvent<HTMLFormElement>): Promise<void> {
    event.preventDefault()
    if (pending || !editor || editor.kind === 'delete') return
    const fields = new FormData(event.currentTarget)
    const name = String(fields.get('name') ?? '').trim()
    if (editor.kind !== 'domains' && !name) {
      setError('invalidProjectName')
      return
    }
    const domains = resolveOfficialDomains(String(fields.get('officialDomains') ?? '').split(/[\s,，;；]+/).filter(Boolean))
    if (!domains) {
      setError('invalidOfficialDomains')
      return
    }
    setPending(true)
    setError(undefined)
    try {
      const signal = new AbortController().signal
      const next = editor.kind === 'new' ? await createProject(name, domains, signal)
        : editor.kind === 'rename' ? await renameProject(editor.target.id, name, signal)
          : await saveOfficialDomains(editor.target.id, domains, signal)
      setList(previous => editor.kind === 'new' ? [...(previous ?? []), next] : previous?.map(item => item.id === next.id ? next : item))
      if (editor.kind === 'new') selectProject(next)
      else if (next.id === project.id) updateProject(next)
      setEditor(undefined)
    } catch (reason) {
      setError(reason instanceof ApiError ? reason.code : 'historyUnavailable')
    } finally {
      setPending(false)
    }
  }

  async function confirmDelete(): Promise<void> {
    if (pending || editor?.kind !== 'delete' || editor.target.id === DEFAULT_PROJECT_ID || !list) return
    const targetId = editor.target.id
    const fallback = list.find(item => item.id === DEFAULT_PROJECT_ID)
    if (!fallback) return
    setPending(true)
    setError(undefined)
    try {
      await deleteProject(targetId, new AbortController().signal)
      setList(previous => previous?.filter(item => item.id !== targetId))
      if (project.id === targetId) selectProject(fallback)
      setEditor(undefined)
    } catch (reason) {
      setError(reason instanceof ApiError ? reason.code : 'historyUnavailable')
    } finally {
      setPending(false)
    }
  }

  const closeEditor = (): void => {
    if (!pending) openEditor(undefined)
  }

  const mode = editor?.kind
  const target = editor && editor.kind !== 'new' ? editor.target : undefined
  const targetName = target?.name ?? t('defaultProject')
  const form = editor && mode !== 'delete' && (
    <form key={mode} id={formId} className="yb-project-form" onSubmit={event => { void save(event) }}>
      {mode !== 'domains' && <label><span>{t('projectName')}</span><Input name="name" maxLength={80} required disabled={pending}
        defaultValue={mode === 'rename' ? targetName : ''} data-modal-autofocus={mode === 'rename' ? '' : undefined} /></label>}
      {mode !== 'rename' && <label><span>{t('officialDomains')}</span><textarea name="officialDomains" rows={3} maxLength={10240}
        disabled={pending} data-modal-autofocus={mode === 'domains' ? '' : undefined}
        placeholder={t('officialDomainsExample')} defaultValue={mode === 'domains' ? target?.officialDomains?.join('\n') : ''} />
      </label>}
    </form>
  )
  return <nav className="yb-project" aria-label={t('projects')}>
    <ProjectPicker t={t} project={project} projects={list} disabled={pending}
      onSelect={(item) => { openEditor(undefined); selectProject(item) }}
      onAction={(kind, target) => { openEditor({ kind, target }) }} onCreate={() => { openEditor({ kind: 'new' }) }} />
    <Button type="button" variant="ghost" aria-pressed={historyOpen} onClick={toggleHistory}>
      <GeoIcon name="history" />{t(historyOpen ? 'backToSearch' : 'history')}
    </Button>
    {error && !target && <div className="yb-actions">
      <p className="yb-error" role="alert">{t(error)}</p>
      {!list && <Button type="button" variant="outline" onClick={() => { setError(undefined); setLoadAttempt(count => count + 1) }}>{t('retry')}</Button>}
    </div>}
    <Modal open={editor !== undefined} onClose={closeEditor} closeLabel={t('closeProjectDialog')}
      className="yb-project-dialog" title={t(mode === 'new' ? 'newProject' : mode === 'delete' ? 'deleteProject' : mode === 'rename' ? 'renameProject' : 'editOfficialDomains')}
      description={mode === 'delete' ? t('deleteProjectDescription', { name: targetName }) : undefined}
      {...(mode === 'delete' ? { tone: 'warning' as const } : {})}
      footer={<>
        <Button type="button" variant="outline" disabled={pending} data-modal-autofocus={mode === 'delete' ? '' : undefined}
          onClick={closeEditor}>{t('cancel')}</Button>
        {mode === 'delete'
          ? <Button type="button" variant="primary" disabled={pending} onClick={() => { void confirmDelete() }}>
            {t(pending ? 'deletingProject' : 'deleteProject')}
          </Button>
          : <Button type="submit" form={formId} variant="primary" disabled={pending}>
            {t(pending ? 'loading' : mode === 'new' ? 'createProject' : mode === 'rename' ? 'saveProjectName' : 'saveOfficialDomains')}
          </Button>}
      </>}>
      {form}
      {error && editor && <p className="yb-error" role="alert">{t(error)}</p>}
    </Modal>
  </nav>
}

/** List project searches and open a saved response without sending another search.
 * @param props - Project and revision of completed searches in this view.
 * @returns History list or the selected run.
 */
export function ProjectHistory({ t, project, revision }: PropsLocale<'yuanbao-search'> & {
  project: GeoProject; revision: number
}): ReactNode {
  const projectId = project.id
  const [page, setPage] = useState<HistoryPage>()
  const [cursors, setCursors] = useState<RunId[]>([])
  const [selected, setSelected] = useState<RunId>()
  const [detail, setDetail] = useState<SearchRun>()
  const [error, setError] = useState<SearchError>()
  const [detailError, setDetailError] = useState<SearchError>()
  const [attempt, setAttempt] = useState(0)
  const [detailAttempt, setDetailAttempt] = useState(0)
  const [loading, setLoading] = useState(true)
  const cursor = cursors.at(-1)
  useEffect(() => {
    const controller = new AbortController()
    setLoading(true)
    setError(undefined)
    void history(projectId, controller.signal, cursor).then(result => {
      if (!controller.signal.aborted) setPage(result)
    }, reason => {
      if (!controller.signal.aborted) setError(reason instanceof ApiError ? reason.code : 'historyUnavailable')
    }).finally(() => { if (!controller.signal.aborted) setLoading(false) })
    return () => { controller.abort() }
  }, [projectId, cursor, revision, attempt])
  useEffect(() => {
    if (selected === undefined) return
    const controller = new AbortController()
    void savedRun(projectId, selected, controller.signal).then(result => {
      if (!controller.signal.aborted) setDetail(result)
    }, reason => {
      if (!controller.signal.aborted) setDetailError(reason instanceof ApiError ? reason.code : 'historyUnavailable')
    })
    return () => { controller.abort() }
  }, [projectId, selected, detailAttempt, revision])

  if (selected) return <section className="yb-history">
    <div className="yb-section-head">
      <Button type="button" variant="outline" onClick={() => { setSelected(undefined); setDetail(undefined); setDetailError(undefined) }}>{t('backToHistory')}</Button>
      {detail && <time dateTime={new Date(detail.createdAt).toISOString()}>{new Date(detail.createdAt).toLocaleString()}</time>}
    </div>
    {detail ? <>
      <div className="yb-history-metadata">
        <strong>{detail.query}</strong>
        {detail.scope === 'all' ? <span>{t('allPlatforms')}</span> : <ProviderLogo t={t} provider={detail.scope} />}
        <span>{t(runStateLabels[runState(detail)])}</span>
        {detail.scope === 'all' && typeof detail.parameters?.count === 'number' && <>
          <span>{t('perPlatformLimit')} {detail.parameters.count}</span>
          <span>{t(detail.parameters.publishedWithin === 'oneYear' ? 'pastYear' : 'anytime')}</span>
        </>}
      </div>
      {detail.parameters == null ? <p className="yb-muted yb-history-parameters">{t('historyParametersUnknown')}</p>
        : <details className="yb-snippet yb-history-parameters"><summary>{t('historyParameters')}</summary>
          <pre>{JSON.stringify(detail.parameters, null, 2)}</pre>
        </details>}
      {detail.groups.length > 0 ? <ExposureResults t={t} query={detail.query} brand={detail.brand} groups={detail.groups}
        officialDomains={project.officialDomains ?? []}
        {...(detail.matchTerm === undefined ? {} : { matchTerm: detail.matchTerm })} />
        : detail.error && detail.state !== 'cancelled' && <p className="yb-error" role="alert">{t(detail.error)}</p>}
    </>
      : detailError ? <div className="yb-actions"><p className="yb-error" role="alert">{t(detailError)}</p>
        <Button type="button" variant="outline" onClick={() => { setDetailError(undefined); setDetailAttempt(count => count + 1) }}>{t('retry')}</Button>
      </div> : <p className="yb-empty" role="status">{t('loading')}</p>}
  </section>

  return <section className="yb-history" aria-busy={loading}>
    <div className="yb-section-head"><h2>{t('history')}</h2></div>
    {error && <div className="yb-actions"><p className="yb-error" role="alert">{t(error)}</p>
      <Button type="button" variant="outline" onClick={() => { setAttempt(count => count + 1) }}>{t('retry')}</Button>
    </div>}
    {page && page.runs.length > 0 ? <ul className="yb-history-list">
      {page.runs.map(run => <li key={run.id}>
        <button type="button" className="yb-history-row" onClick={() => { setSelected(run.id) }}>
          <span className="yb-history-query"><strong>{run.query}</strong><small className="yb-history-metadata">
            {run.scope === 'all' ? <span>{t('allPlatforms')}</span> : <ProviderLogo t={t} provider={run.scope} />}
            {run.brand && <span>{run.brand}</span>}
          </small></span>
          <span className="yb-history-count">{t(runStateLabels[runState(run)])}
            <small>{t('resultCountLabel')} {run.resultCount}</small></span>
          <time dateTime={new Date(run.createdAt).toISOString()}>{new Date(run.createdAt).toLocaleString()}</time>
        </button>
      </li>)}
    </ul> : !error && <p className="yb-empty" role="status">{t(loading ? 'loadingHistory' : 'noHistory')}</p>}
    {(cursors.length > 0 || page?.next) && <div className="yb-actions yb-pagination">
      <Button type="button" variant="outline" disabled={loading || cursors.length === 0} onClick={() => { setCursors(list => list.slice(0, -1)) }}>{t('newerRuns')}</Button>
      <Button type="button" variant="outline" disabled={loading || !page?.next} onClick={() => {
        const next = page?.next
        if (next) setCursors(list => [...list, next])
      }}>{t('olderRuns')}</Button>
    </div>}
  </section>
}
