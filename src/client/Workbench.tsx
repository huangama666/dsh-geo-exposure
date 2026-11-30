/** Keyword search, brand matching, and inspection of ranked sources. */
import { Button, Input, SegmentedTabs, type SegmentedTab } from '@deepseek-ai/dsh-client-ui-primitives'
import type { PropsLocale, PropsRuntime } from '@deepseek-ai/dsh-client-ui-slots'
import { useCallback, useEffect, useId, useRef, useState, type FormEvent, type ReactNode } from 'react'
import { GLM_QUERY_LIMIT } from '../glm-options.ts'
import { BAIDU_QUERY_LIMIT, baiduQueryLength } from '../baidu-options.ts'
import { DOUBAO_QUERY_LIMIT } from '../doubao-options.ts'
import { DEFAULT_PROJECT_ID, PROVIDERS, type GeoProject, type ProjectId, type Provider, type SearchInput, type SearchResponse } from '../types.ts'
import { ApiError, search, searchBaidu, searchDeepSeek, searchDoubao, searchGlm, searchKimi } from './api.ts'
import { BaiduFilters, baiduInput } from './BaiduFilters.tsx'
import { DeepSeekFilters } from './DeepSeekFilters.tsx'
import { buildDeepSeekQuery, type DeepSeekFilters as FilterValues } from './deepseek-query.ts'
import { GlmFilters, glmInput } from './GlmFilters.tsx'
import { DoubaoFilters, doubaoInput } from './DoubaoFilters.tsx'
import { providerLabels, searchErrorLabel } from './locales.ts'
import { BatchPanel } from './BatchPanel.tsx'
import { KeywordReport } from './KeywordReport.tsx'
import { KeywordCreation } from './KeywordCreation.tsx'
import { ProjectMenu, ProjectHistory } from './ProjectHistory.tsx'
import { hostname, matchesBrand } from '../matching.ts'
import { ProviderLogo } from './ProviderLogo.tsx'
import { RankedResult } from './RankedResult.tsx'
import { GeoIcon } from './GeoIcon.tsx'

const MODES = ['web', 'vertical', 'mixed'] as const
const FRESHNESS = ['d7', 'd30', 'm3', 'y1'] as const
const INDUSTRIES = ['gov', 'news', 'acad', 'finance'] as const
const COUNTS = [10, 20, 30, 40, 50] as const
const DEEPSEEK_QUERY_LIMIT = 128

type CompletedSearch = { response: SearchResponse; brand: string; query: string; verticalOnly: boolean; images: boolean }

/** Render the sidebar icon at the GEO interface's common size.
 * @param props - Slot presentation props.
 * @returns Product search glyph.
 */
export function SidebarIcon(_props: PropsRuntime<'sidebar.panellist'>): ReactNode {
  return <GeoIcon name="search" />
}

/** Render one search workspace with the latest successful result set.
 * @param props - Copy supplied by the main slot.
 * @returns Search form, metrics, and ranked source list.
 */
export function Workbench({ t }: PropsLocale<'yuanbao-search'>): ReactNode {
  const [project, setProject] = useState<GeoProject>({ id: DEFAULT_PROJECT_ID, name: null })
  const [historyOpen, setHistoryOpen] = useState(false)
  const [scrolling, setScrolling] = useState(false)
  const scrollTimer = useRef<ReturnType<typeof setTimeout>>()
  useEffect(() => () => { clearTimeout(scrollTimer.current) }, [])
  const selectProject = useCallback((next: GeoProject): void => {
    setProject(next)
    setHistoryOpen(false)
  }, [])
  return <section className="yb-workbench" data-scrolling={scrolling} onScroll={() => {
    setScrolling(true)
    clearTimeout(scrollTimer.current)
    scrollTimer.current = setTimeout(() => { setScrolling(false) }, 1200)
  }}>
    <div className="yb-layout">
      <div className="yb-body">
        <header className="yb-header">
          <h1>{t('workbenchTitle')}</h1>
          <ProjectMenu t={t} project={project} selectProject={selectProject} updateProject={setProject} historyOpen={historyOpen}
            toggleHistory={() => { setHistoryOpen(open => !open) }} />
        </header>
        <ProjectSearch key={project.id} t={t} project={project} historyOpen={historyOpen} />
      </div>
    </div>
  </section>
}

type SearchView = 'dashboard' | 'tools' | 'keywords' | 'creation' | 'article'

function ProjectSearch({ t, project, historyOpen }: PropsLocale<'yuanbao-search'> & {
  project: GeoProject
  historyOpen: boolean
}): ReactNode {
  const [view, setView] = useState<SearchView>('dashboard')
  const [creationOpened, setCreationOpened] = useState(false)
  const [provider, setProvider] = useState<Provider>('deepseek')
  const [revision, setRevision] = useState(0)
  const updateHistory = (): void => { setRevision(current => current + 1) }
  const id = useId()
  const tabs = [
    { value: 'dashboard', label: t('workbenchTab'), id: `${id}-dashboard`, panelId: `${id}-dashboard-panel` },
    { value: 'tools', label: t('providerToolsTab'), id: `${id}-tools`, panelId: `${id}-tools-panel` },
    { value: 'keywords', label: t('keywordReport'), id: `${id}-keywords`, panelId: `${id}-keywords-panel` },
    { value: 'creation', label: t('creationTab'), id: `${id}-creation`, panelId: `${id}-creation-panel` },
    { value: 'article', label: t('articleTab'), id: `${id}-article`, panelId: `${id}-article-panel` },
  ] as const satisfies readonly SegmentedTab<SearchView>[]
  return <>
    {historyOpen && <ProjectHistory t={t} project={project} revision={revision} />}
    <div hidden={historyOpen}>
      <div className="yb-view-nav">
        <SegmentedTabs<SearchView> items={tabs} value={view} onChange={(next) => {
          if (next === 'creation' || next === 'article') setCreationOpened(true)
          setView(next)
        }} label={t('workbenchViews')} />
      </div>
      <div role="tabpanel" id={tabs[0].panelId} aria-labelledby={tabs[0].id} hidden={view !== 'dashboard'}>
        <BatchPanel t={t} project={project} onSearchEnd={updateHistory} />
      </div>
      <div role="tabpanel" id={tabs[1].panelId} aria-labelledby={tabs[1].id} hidden={view !== 'tools'}>
        <div className="yb-tool-picker">
          <label htmlFor={`${id}-provider`}>{t('providers')}</label>
          <ProviderLogo t={t} provider={provider} />
          <select id={`${id}-provider`} value={provider} onChange={(event) => {
            const next = PROVIDERS.find(item => item === event.target.value)
            if (next) setProvider(next)
          }}>
            {PROVIDERS.map(item => <option value={item} key={item}>{t(providerLabels[item])}</option>)}
          </select>
        </div>
        {PROVIDERS.map(item => <div key={item} hidden={provider !== item}>
          <SearchPanel t={t} provider={item} projectId={project.id} onSearchEnd={updateHistory} />
        </div>)}
      </div>
      <div role="tabpanel" id={tabs[2].panelId} aria-labelledby={tabs[2].id} hidden={view !== 'keywords'}>
        {view === 'keywords' && !historyOpen && <KeywordReport t={t} project={project} revision={revision} />}
      </div>
      {creationOpened && <KeywordCreation t={t} projectId={project.id}
        view={view === 'creation' || view === 'article' ? view : undefined}
        keywordPanel={{ id: tabs[3].panelId, labelledBy: tabs[3].id }}
        articlePanel={{ id: tabs[4].panelId, labelledBy: tabs[4].id }} onOpenArticle={() => { setView('article') }} />}
    </div>
  </>
}

function SearchPanel({ t, provider, projectId, onSearchEnd }: PropsLocale<'yuanbao-search'> & {
  provider: Provider
  projectId: ProjectId
  onSearchEnd: () => void
}): ReactNode {
  const isDeepSeek = provider === 'deepseek'
  const isQuark = provider === 'quark'
  const usesGlm = provider === 'glm' || isQuark
  const isDoubao = provider === 'doubao'
  const isKimi = provider === 'kimi'
  const isBaidu = provider === 'baidu'
  const [completed, setCompleted] = useState<CompletedSearch>()
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<ApiError>()
  const [saveFailed, setSaveFailed] = useState(false)
  const [query, setQuery] = useState('')
  const [filters, setFilters] = useState<FilterValues>({})
  const keywords = query.trim()
  const composed = isDeepSeek ? buildDeepSeekQuery(keywords, filters) : { query: keywords }
  const phrase = composed.query
  const limit = isDeepSeek ? DEEPSEEK_QUERY_LIMIT : usesGlm ? GLM_QUERY_LIMIT
    : isDoubao ? DOUBAO_QUERY_LIMIT : isBaidu ? BAIDU_QUERY_LIMIT : undefined
  const queryLength = isBaidu ? baiduQueryLength(keywords) : limit === undefined ? 0 : Array.from(phrase ?? '').length
  const tooLong = limit !== undefined && queryLength > limit
  const canSearch = !busy && Boolean(keywords && phrase) && !tooLong

  async function submit(event: FormEvent<HTMLFormElement>): Promise<void> {
    event.preventDefault()
    if (!canSearch || !phrase) return
    const fields = new FormData(event.currentTarget)
    const read = (name: string): string => {
      const value = fields.get(name)
      return typeof value === 'string' ? value.trim() : ''
    }
    const question = read('originalQuestion')
    if (isDeepSeek && Array.from(question).length > DEEPSEEK_QUERY_LIMIT) {
      setError(new ApiError('invalid'))
      return
    }
    const brand = read('brand')
    const geo = { projectId, brand, keyword: keywords }
    setError(undefined)
    setSaveFailed(false)
    setBusy(true)
    try {
      const mode = read('mode') === '1' ? 1 : read('mode') === '2' ? 2 : 0
      const count = COUNTS.find(value => String(value) === read('count')) ?? 20
      let outcome: Awaited<ReturnType<typeof search>>
      let images = false
      switch (provider) {
        case 'deepseek':
          outcome = await searchDeepSeek({ query: phrase, count, ...(question ? { ori_question: question } : {}) }, geo)
          break
        case 'yuanbao':
          outcome = await search(yuanbaoInput(phrase, mode, count, read, fields.has('attachments')), geo)
          break
        case 'glm': case 'quark':
          outcome = await searchGlm(glmInput(phrase, read, fields.has('glmIntent'), isQuark), geo)
          break
        case 'doubao': {
          const doubao = doubaoInput(phrase, read, fields)
          if (!doubao) throw new ApiError('invalid')
          images = doubao.SearchType === 'image'
          outcome = await searchDoubao(doubao, geo)
          break
        }
        case 'kimi':
          outcome = await searchKimi({ text_query: phrase, limit: Number(read('kimiCount')), include_content: fields.has('kimiContent') }, geo)
          break
        case 'baidu':
          outcome = await searchBaidu(baiduInput(phrase, read, fields), geo)
          break
      }
      setSaveFailed(outcome.historySaveFailed)
      setCompleted({ response: outcome.result, brand, query: phrase,
        verticalOnly: provider === 'yuanbao' && mode === 1, images })
    } catch (reason) {
      const failure = reason instanceof ApiError ? reason : new ApiError('unavailable')
      setError(failure)
      setSaveFailed(failure.historySaveFailed)
    } finally {
      setBusy(false)
      onSearchEnd()
    }
  }

  const response = completed?.response
  const results = response?.results ?? []
  const brand = completed?.brand ?? ''
  const matches = results.filter(result => matchesBrand(result, brand))
  const sources = new Set(results.map(result => hostname(result.url)).filter(Boolean)).size
  const metrics = [
    { label: t('results'), value: results.length }, { label: t('sources'), value: sources },
    { label: t('matches'), value: brand ? matches.length : '—' },
    { label: t('best'), value: matches[0] ? `#${matches[0].rank}` : '—' },
  ]

  return <>
    <form className="yb-form" onSubmit={(event) => { void submit(event) }}>
      <div className="yb-query-grid">
        <label>
          <span>{t('query')}</span>
          <Input name="query" value={query} onChange={(event) => { setQuery(event.target.value) }}
            placeholder={t('queryHint')} maxLength={limit === undefined ? 1500 : limit * 2} required icon={<GeoIcon name="search" />} />
          {(usesGlm || isDoubao || isBaidu) && <small className={tooLong ? 'yb-error' : 'yb-muted'}>{queryLength} / {limit}
            {tooLong && <> · {t(isBaidu ? 'baiduQueryTooLong' : isDoubao ? 'doubaoQueryTooLong' : 'glmQueryTooLong')}</>}</small>}
        </label>
        <label><span>{t('brand')}</span><Input name="brand" placeholder={t('brandHint')} maxLength={200} /></label>
      </div>
      {isDeepSeek ? <>
        <div className="yb-deepseek-filters">
          <label><span>{t('originalQuestion')}</span><Input name="originalQuestion" maxLength={DEEPSEEK_QUERY_LIMIT * 2} placeholder={t('originalQuestionHint')} /></label>
          <label><span>{t('count')}</span><select name="count" defaultValue="20">{COUNTS.map(value => <option key={value}>{value}</option>)}</select></label>
        </div>
        <DeepSeekFilters t={t} values={filters} change={(name, value) => { setFilters(current => ({ ...current, [name]: value })) }}
          composed={composed} length={queryLength} limit={DEEPSEEK_QUERY_LIMIT} />
      </> : usesGlm ? <GlmFilters t={t} quark={isQuark} /> : isDoubao ? <DoubaoFilters t={t} /> : isBaidu ? <BaiduFilters t={t} /> : isKimi ? <div className="yb-deepseek-filters">
        <label><span>{t('count')}</span><Input name="kimiCount" type="number" min={1} max={20} step={1} defaultValue={5} required /></label>
        <label className="yb-checkbox"><input name="kimiContent" type="checkbox" />{t('kimiContent')}</label>
      </div> : <div className="yb-filter-grid">
        <label><span>{t('mode')}</span><select name="mode">{MODES.map((mode, index) => <option key={mode} value={index}>{t(mode)}</option>)}</select></label>
        <label><span>{t('freshness')}</span><select name="freshness"><option value="">{t('anytime')}</option>{FRESHNESS.map(value => <option key={value} value={value}>{t(value)}</option>)}</select></label>
        <label><span>{t('industry')}</span><select name="industry"><option value="">{t('allIndustries')}</option>{INDUSTRIES.map(value => <option key={value} value={value}>{t(value)}</option>)}</select></label>
        <label><span>{t('count')}</span><select name="count" defaultValue="20">{COUNTS.map(value => <option key={value}>{value}</option>)}</select></label>
        <label className="yb-site"><span>{t('site')}</span><Input name="site" placeholder={t('siteHint')} maxLength={1280} /></label>
      </div>}
      <div className="yb-actions yb-query-actions">
        {provider === 'yuanbao' && <label className="yb-checkbox"><input type="checkbox" name="attachments" />{t('attachments')}</label>}
        {usesGlm && <label className="yb-checkbox"><input type="checkbox" name="glmIntent" />{t('glmIntent')}</label>}
        <Button type="submit" variant="primary" disabled={!canSearch}>{t(busy ? 'searching' : 'search')}</Button>
      </div>
    </form>
    {saveFailed && <p className="yb-error" role="alert">{t('historySaveFailed')}</p>}
    {error && <p className="yb-error" role="alert">{t(searchErrorLabel(provider, error.code))}{error.requestId && <small>{t('request')} {error.requestId}</small>}</p>}
    {completed ? <div className="yb-results" aria-busy={busy}>
      <dl className="yb-metrics">{metrics.map(metric => <div key={metric.label}><dt>{metric.label}</dt><dd>{metric.value}</dd></div>)}</dl>
      <div className="yb-results-heading">
        <h2>{t(isDoubao ? completed.images ? 'doubaoImageRanking' : 'doubaoRanking' : 'results')}</h2>
        <span>{completed.query}</span>{response?.version && <span className="yb-badge">{t(response.version)}</span>}
      </div>
      {results.length === 0 ? <p className="yb-empty" role="status">{t(completed.verticalOnly ? 'emptyVertical' : 'empty')}</p> : <ol className="yb-list">
        {results.map(result => <RankedResult key={result.rank} t={t} result={result} brand={brand} provider={provider} />)}
      </ol>}
      {response?.requestId && <p className="yb-request">{t('request')} {response.requestId}</p>}
    </div> : busy && <p className="yb-empty" role="status">{t('searching')}</p>}
  </>
}

function yuanbaoInput(query: string, mode: SearchInput['Mode'], count: SearchInput['Cnt'],
  read: (name: string) => string, attachments: boolean): SearchInput {
  const freshness = FRESHNESS.find(value => value === read('freshness'))
  const industry = INDUSTRIES.find(value => value === read('industry'))
  const site = read('site')
  return { Query: query, Mode: mode, Cnt: count, ...(freshness ? { Freshness: freshness } : {}),
    ...(industry ? { Industry: industry } : {}), ...(site ? { Site: site } : {}), ...(attachments ? { Deeplinks: true } : {}) }
}
