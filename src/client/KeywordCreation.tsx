/** Expand keywords, analyze a selected or entered phrase, then edit its article. */
import { Button, Input, MarkdownText, writeClipboard } from '@deepseek-ai/dsh-client-ui-primitives'
import type { PropsLocale } from '@deepseek-ai/dsh-client-ui-slots'
import { useEffect, useId, useMemo, useRef, useState, type FormEvent, type ReactNode } from 'react'
import { CREATION_COUNTS, CREATION_LIMITS, keywordKey, resolveAnalysis, type CreationSubject, type KeywordAnalysis, type KeywordArticle, type KeywordCandidate, type KeywordId, type SavedKeyword } from '../creation-options.ts'
import type { ProjectId } from '../types.ts'
import { adoptKeyword, analyzeKeyword, ApiError, deleteKeyword, expandKeywords, keywordLibrary, writeKeywordArticle } from './api.ts'
import { CreationPlan } from './CreationPlan.tsx'
import { ArticleRichText } from './ArticleRichText.tsx'
import { GeoModal as Modal } from './GeoModal.tsx'
import type { CopyKey } from './locales.ts'

type DraftState = {
  term?: string
  material?: string
  analysis?: KeywordAnalysis
  analyzedFor?: string
  draft?: KeywordArticle
  draftedFor?: string
  edited?: boolean
}
type Operation = 'expand' | 'analyze' | 'article' | 'adopt' | 'delete'

function KeywordDetails({ keyword }: PropsLocale<'yuanbao-search'> & { keyword: KeywordCandidate }): ReactNode {
  return <span className="yb-creation-keyword">
    <strong>{keyword.term}</strong>
    <span className="yb-creation-detail">{keyword.question}</span>
    <span className="yb-creation-detail">{keyword.intent}</span>
  </span>
}

function asMarkdown({ title, summary, body }: KeywordArticle): string {
  return `# ${title.trim()}\n\n${summary.trim()}\n\n${body.trim()}\n`
}

function download(draft: KeywordArticle): void {
  const url = URL.createObjectURL(new Blob([asMarkdown(draft)], { type: 'text/markdown;charset=utf-8' }))
  const link = document.createElement('a')
  link.href = url
  link.download = `${draft.title.trim().replace(/[^\p{L}\p{N} _-]/gu, '').slice(0, 70) || 'article'}.md`
  link.click()
  window.setTimeout(() => { URL.revokeObjectURL(url) }, 1000)
}

/** Render the model-backed keyword and draft editor for one open project.
 * @param props - Localized GEO workbench copy and active project.
 * @returns Keyword candidates, authoring actions, and the active article editor.
 */
export function KeywordCreation({ t, projectId, view, keywordPanel, articlePanel, onOpenArticle }: PropsLocale<'yuanbao-search'> & {
  projectId: ProjectId
  view: 'creation' | 'article' | undefined
  keywordPanel: { id: string; labelledBy: string }
  articlePanel: { id: string; labelledBy: string }
  onOpenArticle: () => void
}): ReactNode {
  const id = useId()
  const [seed, setSeed] = useState('')
  const [count, setCount] = useState(String(CREATION_COUNTS.default))
  const [candidates, setCandidates] = useState<KeywordCandidate[]>([])
  const [library, setLibrary] = useState<SavedKeyword[]>()
  const [libraryError, setLibraryError] = useState<CopyKey>()
  const [reload, setReload] = useState(0)
  const [selected, setSelected] = useState<KeywordId>()
  const [drafts, setDrafts] = useState(() => new Map<KeywordId | 'manual', DraftState>())
  const [busy, setBusy] = useState<Operation>()
  const [notice, setNotice] = useState<{ key: CopyKey; error?: boolean }>()
  const [preview, setPreview] = useState(false)
  const [draftProgress, setDraftProgress] = useState<KeywordArticle>()
  const [confirmReplace, setConfirmReplace] = useState(false)
  const [deleteTarget, setDeleteTarget] = useState<SavedKeyword>()
  const active = useRef<AbortController | undefined>()
  useEffect(() => () => { active.current?.abort() }, [])
  useEffect(() => {
    const controller = new AbortController()
    void keywordLibrary(projectId, controller.signal).then((items) => {
      if (!controller.signal.aborted) setLibrary(items)
    }, (error: unknown) => {
      if (!controller.signal.aborted) setLibraryError(error instanceof ApiError ? error.code : 'keywordLibraryUnavailable')
    })
    return () => { controller.abort() }
  }, [projectId, reload])

  const keyword = library?.find(item => item.id === selected)
  const savedKeys = new Set(library?.map(item => keywordKey(item.term)))
  const editorKey = selected ?? 'manual'
  const editor = drafts.get(editorKey)
  const term = editor?.term ?? keyword?.term ?? ''
  const material = editor?.material ?? ''
  const inputKey = JSON.stringify([term.trim(), material.trim()])
  const analysis = editor?.analysis
  const analysisCurrent = analysis !== undefined && editor?.analyzedFor === inputKey
  const canDraft = analysisCurrent && resolveAnalysis(analysis) !== undefined && busy === undefined
  const planKey = JSON.stringify([inputKey, analysis])
  const draft = editor?.draft
  const subject: CreationSubject = keyword && term.trim() === keyword.term
    ? { projectId, keywordId: keyword.id, material }
    : { projectId, term: term.trim(), material }
  const countValue = Number(count)
  const canExpand = Boolean(seed.trim()) && Number.isInteger(countValue)
    && countValue >= CREATION_COUNTS.min && countValue <= CREATION_COUNTS.max && busy === undefined
  const labels = useMemo(() => ({ code: { copyLabel: t('creationCopy'), copiedLabel: t('creationCopied') },
    footnotes: t('creationFootnotes') }), [t])

  function update(keywordId: KeywordId | 'manual', change: DraftState): void {
    setDrafts(previous => new Map(previous).set(keywordId, { ...previous.get(keywordId), ...change }))
  }

  async function run(operation: Operation, generate: (signal: AbortSignal) => Promise<void>): Promise<void> {
    if (active.current) return
    const controller = new AbortController()
    active.current = controller
    setBusy(operation)
    setNotice(undefined)
    try {
      await generate(controller.signal)
    } catch (error) {
      if (!controller.signal.aborted) {
        const fallback = operation === 'adopt' || operation === 'delete' ? 'keywordLibraryUnavailable' : 'creationFailed'
        setNotice({ key: error instanceof ApiError ? error.code : fallback, error: true })
      }
    } finally {
      if (active.current === controller) {
        setBusy(undefined)
        active.current = undefined
      }
    }
  }

  function expand(event: FormEvent<HTMLFormElement>): void {
    event.preventDefault()
    if (!canExpand) return
    void run('expand', async (signal) => {
      const { keywords } = await expandKeywords(seed.trim(), countValue, signal)
      if (!signal.aborted) setCandidates(keywords)
    })
  }

  function adopt(candidate: KeywordCandidate): void {
    void run('adopt', async (signal) => {
      const item = await adoptKeyword(projectId, candidate, signal)
      if (!signal.aborted) setLibrary(previous => previous?.some(saved => saved.id === item.id) ? previous : [item, ...(previous ?? [])])
    })
  }

  function remove(): void {
    if (!deleteTarget) return
    const { id: keywordId } = deleteTarget
    setDeleteTarget(undefined)
    void run('delete', async (signal) => {
      await deleteKeyword(projectId, keywordId, signal)
      if (signal.aborted) return
      setLibrary(previous => previous?.filter(item => item.id !== keywordId))
      setDrafts((previous) => {
        const next = new Map(previous)
        next.delete(keywordId)
        return next
      })
      if (selected === keywordId) {
        setSelected(undefined)
        setPreview(false)
      }
    })
  }

  function analyze(): void {
    if (!term.trim()) return
    void run('analyze', async (signal) => {
      const generated = await analyzeKeyword(subject, signal)
      if (!signal.aborted) update(editorKey, { analysis: generated, analyzedFor: inputKey })
    })
  }

  function createDraft(): void {
    if (!canDraft) return
    setConfirmReplace(false)
    void run('article', async (signal) => {
      const empty = { title: analysis.title, summary: '', body: '' }
      let partial = empty
      let paint: number | undefined
      setDraftProgress(empty)
      try {
        const generated = await writeKeywordArticle(subject, analysis, signal, frame => {
          if (signal.aborted) return
          partial = frame.type === 'reset' ? empty : { ...partial, [frame.field]: partial[frame.field] + frame.text }
          paint ??= window.requestAnimationFrame(() => {
            paint = undefined
            if (!signal.aborted) setDraftProgress(partial)
          })
        })
        if (signal.aborted) return
        update(editorKey, { draft: generated, draftedFor: planKey, edited: false })
        setPreview(false)
      } finally {
        if (paint !== undefined) window.cancelAnimationFrame(paint)
        setDraftProgress(undefined)
      }
    })
  }

  function edit(field: keyof KeywordArticle, value: string): void {
    if (!draft) return
    update(editorKey, { draft: { ...draft, [field]: value }, edited: true })
    setNotice(undefined)
  }

  function cancel(): void {
    active.current?.abort()
    setNotice({ key: 'creationCancelled' })
  }

  async function copy(): Promise<void> {
    if (!draft) return
    const copied = await writeClipboard(asMarkdown(draft))
    setNotice(copied ? { key: 'creationCopied' } : { key: 'creationCopyFailed', error: true })
  }

  return <>
    <section role="tabpanel" id={keywordPanel.id} aria-labelledby={keywordPanel.labelledBy} hidden={view !== 'creation'}>
      <div className="yb-creation">
        <form className="yb-creation-seed" onSubmit={expand}>
          <label htmlFor={`${id}-seed`}>{t('creationSeed')}
            <Input id={`${id}-seed`} value={seed} maxLength={CREATION_LIMITS.seed} placeholder={t('creationSeedExample')}
              disabled={busy !== undefined} onChange={(event) => { setSeed(event.target.value) }} />
          </label>
          <label htmlFor={`${id}-count`}>{t('creationCount')}
            <Input id={`${id}-count`} type="number" min={CREATION_COUNTS.min} max={CREATION_COUNTS.max} step={1} required
              value={count} disabled={busy !== undefined} onChange={(event) => { setCount(event.target.value) }} />
          </label>
          <Button type="submit" variant="primary" disabled={!canExpand}>{t('creationExpand')}</Button>
        </form>
        {busy && busy !== 'analyze' && busy !== 'article' && <div className="yb-creation-actions">
          <p className="yb-muted" role="status">{t(busy === 'expand' ? 'creationExpanding' : 'loading')}</p>
          {busy === 'expand' && <Button type="button" size="sm" variant="outline" onClick={cancel}>{t('cancel')}</Button>}
        </div>}
        {notice && <p className={notice.error ? 'yb-error' : 'yb-muted'} role={notice.error ? 'alert' : 'status'}>{t(notice.key)}</p>}
        <div className="yb-keyword-grid">
          <section className="yb-creation-card" aria-labelledby={`${id}-candidates`}>
            <h2 id={`${id}-candidates`}>{t('creationCandidates')}</h2>
            {candidates.length === 0 ? <p className="yb-muted">{t('creationNoCandidates')}</p> :
              <ul className="yb-creation-options">
                {candidates.map((item) => {
                  const adopted = savedKeys.has(keywordKey(item.term))
                  return <li className="yb-creation-option-row" key={item.term}>
                    <KeywordDetails t={t} keyword={item} />
                    <Button type="button" size="sm" variant="outline" disabled={!library || adopted || busy !== undefined}
                      onClick={() => { adopt(item) }}>{t(adopted ? 'creationAdopted' : 'creationAdopt')}</Button>
                  </li>
                })}
              </ul>}
          </section>
          <fieldset className="yb-creation-card" disabled={busy !== undefined}>
            <legend>{t('creationLibrary')}</legend>
            {libraryError ? <div>
              <p className="yb-error" role="alert">{t(libraryError)}</p>
              <Button type="button" size="sm" variant="outline" onClick={() => {
                setLibraryError(undefined)
                setReload(value => value + 1)
              }}>{t('retry')}</Button>
            </div> : !library ? <p className="yb-muted" role="status">{t('loading')}</p> : library.length === 0
              ? <p className="yb-muted">{t('creationLibraryEmpty')}</p>
              : <ul className="yb-creation-options">
                {library.map(item => <li className="yb-creation-option-row" key={item.id}>
                  <label className="yb-creation-option">
                    <input type="radio" name={`${id}-library`} checked={selected === item.id} onChange={() => {
                      setSelected(item.id)
                      setPreview(false)
                      setNotice(undefined)
                      onOpenArticle()
                    }} />
                    <KeywordDetails t={t} keyword={item} />
                  </label>
                  <div className="yb-creation-row-actions yb-intent">
                    <Button type="button" size="sm" variant="outline" disabled={busy !== undefined} onClick={() => {
                      setSelected(item.id)
                      setPreview(false)
                      setNotice(undefined)
                      onOpenArticle()
                    }}>{t('creationUseKeyword')}</Button>
                    <Button type="button" size="sm" variant="ghost" aria-label={t('creationDeleteLabel', { keyword: item.term })}
                      onClick={() => { setDeleteTarget(item) }}>{t('creationRemove')}</Button>
                  </div>
                </li>)}
              </ul>}
          </fieldset>
        </div>
        <Button type="button" variant="outline" disabled={busy !== undefined} onClick={() => { setSelected(undefined); setPreview(false); onOpenArticle() }}>
          {t('creationWriteDirect')}
        </Button>
      </div>
    </section>
    <section role="tabpanel" id={articlePanel.id} aria-labelledby={articlePanel.labelledBy} hidden={view !== 'article'}>
      <div className="yb-creation-article yb-article-layout">
        <section className="yb-creation-card" aria-labelledby={`${id}-draft`}>
          <h2 id={`${id}-draft`}>{t('creationSettings')}</h2>
          {notice && <p className={notice.error ? 'yb-error' : 'yb-muted'} role={notice.error ? 'alert' : 'status'}>{t(notice.key)}</p>}
          <div className="yb-creation-fields">
            <label htmlFor={`${id}-term`}>{t('creationKeyword')}
              <Input id={`${id}-term`} value={term} maxLength={CREATION_LIMITS.term} disabled={busy !== undefined}
                placeholder={t('creationKeywordExample')} onChange={(event) => { update(editorKey, { term: event.target.value }) }} />
            </label>
            {keyword && <div className="yb-creation-actions">
              <Button type="button" size="sm" variant="ghost" disabled={busy !== undefined}
                onClick={() => { setSelected(undefined); setPreview(false); setNotice(undefined) }}>{t('creationManual')}</Button>
            </div>}
            <label htmlFor={`${id}-material`}>{t('creationMaterial')}
              <textarea id={`${id}-material`} rows={3} maxLength={CREATION_LIMITS.material} value={material}
                disabled={busy !== undefined} placeholder={t('creationMaterialExample')}
                onChange={(event) => { update(editorKey, { material: event.target.value }) }} />
            </label>
            <div className="yb-creation-actions">
              <Button type="button" variant={analysis ? 'outline' : 'primary'} disabled={busy !== undefined || !term.trim()}
                onClick={analyze}>{t(analysis ? 'creationReanalyze' : 'creationAnalyze')}</Button>
              {busy === 'analyze' && <Button type="button" size="sm" variant="outline" onClick={cancel}>{t('cancel')}</Button>}
            </div>
            {busy === 'analyze' && <p className="yb-muted" role="status">{t('creationAnalyzing')}</p>}
          </div>
          {analysis && <section className="yb-creation-plan" aria-labelledby={`${id}-plan`}>
            <h3 id={`${id}-plan`}>{t('creationPlan')}</h3>
            {!analysisCurrent && <p className="yb-muted" role="status">{t('creationAnalysisStale')}</p>}
            <CreationPlan t={t} id={`${id}-plan`} analysis={analysis} disabled={busy !== undefined || !analysisCurrent}
              onChange={(value) => { update(editorKey, { analysis: value }) }} />
            {!resolveAnalysis(analysis) && <p className="yb-error" role="status">{t('creationPlanIncomplete')}</p>}
            <div className="yb-creation-actions">
              <Button type="button" variant="primary" disabled={!canDraft} onClick={() => {
                if (editor.edited) setConfirmReplace(true)
                else createDraft()
              }}>{t(draft ? 'creationRewrite' : 'creationWrite')}</Button>
              {busy === 'article' && <Button type="button" size="sm" variant="outline" onClick={cancel}>{t('cancel')}</Button>}
            </div>
          </section>}
        </section>
        <section className="yb-creation-card yb-article-draft" aria-labelledby={`${id}-article-title`}>
          <h2 id={`${id}-article-title`}>{t('creationDraft')}</h2>
          {draftProgress && <>
            <p className="yb-muted" role="status">
              {t(draftProgress.summary || draftProgress.body ? 'creationWriting' : 'creationWaitingForText')}
            </p>
            <article className="yb-creation-preview yb-creation-stream">
              <h3>{draftProgress.title}</h3>
              {draftProgress.summary && <p>{draftProgress.summary}</p>}
              {draftProgress.body && <div>{draftProgress.body}</div>}
            </article>
          </>}
          {draft ? <div className="yb-creation-editor" hidden={draftProgress !== undefined}>
            {editor.draftedFor !== planKey && <p className="yb-muted">{t('creationDraftStale')}</p>}
            <div className="yb-creation-toolbar">
              <div className="yb-creation-actions">
                <Button type="button" size="sm" variant={preview ? 'ghost' : 'outline'} aria-pressed={!preview}
                  onClick={() => { setPreview(false) }}>{t('creationEdit')}</Button>
                <Button type="button" size="sm" variant={preview ? 'outline' : 'ghost'} aria-pressed={preview}
                  onClick={() => { setPreview(true) }}>{t('creationPreview')}</Button>
              </div>
              <div className="yb-creation-actions">
                <Button type="button" size="sm" variant="outline" className="yb-intent" onClick={() => { void copy() }}>{t('creationCopy')}</Button>
                <Button type="button" size="sm" variant="outline" className="yb-intent" onClick={() => { download(draft) }}>{t('creationDownload')}</Button>
              </div>
            </div>
            {preview && <article className="yb-creation-preview">
              <h3>{draft.title}</h3>
              <p>{draft.summary}</p>
              <MarkdownText text={draft.body} labels={labels} omitHtml />
            </article>}
            <div className="yb-creation-fields" hidden={preview}>
              <label htmlFor={`${id}-title`}>{t('creationTitle')}
                <Input id={`${id}-title`} value={draft.title} maxLength={CREATION_LIMITS.title} disabled={busy !== undefined}
                  onChange={(event) => { edit('title', event.target.value) }} />
              </label>
              <label htmlFor={`${id}-summary`}>{t('creationSummary')}
                <textarea id={`${id}-summary`} rows={3} value={draft.summary} maxLength={CREATION_LIMITS.summary} disabled={busy !== undefined}
                  onChange={(event) => { edit('summary', event.target.value) }} />
              </label>
              <div>
                <div id={`${id}-body-label`} className="yb-article-body-label">{t('creationBody')}</div>
                <ArticleRichText key={editorKey} t={t} labelledBy={`${id}-body-label`} value={draft.body}
                  disabled={busy !== undefined} onChange={(body) => { edit('body', body) }} />
              </div>
            </div>
          </div> : !draftProgress && <p className="yb-muted">{t('creationDraftEmpty')}</p>}
        </section>
      </div>
    </section>
    <Modal open={confirmReplace} onClose={() => { setConfirmReplace(false) }} closeLabel={t('closeProjectDialog')}
      title={t('creationReplace')} description={t('creationReplaceDescription')} footer={<>
        <Button type="button" variant="outline" data-modal-autofocus="" onClick={() => { setConfirmReplace(false) }}>{t('cancel')}</Button>
        <Button type="button" variant="primary" onClick={createDraft}>{t('creationRewrite')}</Button>
      </>} />
    <Modal open={deleteTarget !== undefined} onClose={() => { setDeleteTarget(undefined) }} closeLabel={t('closeProjectDialog')}
      title={t('creationDelete')} tone="warning" description={t('creationDeleteDescription', { keyword: deleteTarget?.term ?? '' })} footer={<>
        <Button type="button" variant="outline" data-modal-autofocus="" onClick={() => { setDeleteTarget(undefined) }}>{t('cancel')}</Button>
        <Button type="button" variant="primary" onClick={remove}>{t('creationDelete')}</Button>
      </>} />
  </>
}
