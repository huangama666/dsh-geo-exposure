/** Compare saved keyword samples and inspect each platform's daily results. */
import { Button, Input } from '@deepseek-ai/dsh-client-ui-primitives'
import type { PropsLocale } from '@deepseek-ai/dsh-client-ui-slots'
import { useEffect, useRef, useState, type FormEvent, type ReactNode } from 'react'
import type { ExposureMetrics, GeoProject, KeywordReportPage, KeywordSample, KeywordTrendPoint, PlatformSample,
  RunId, SearchError } from '../types.ts'
import { ApiError, keywordReport, keywordTrend } from './api.ts'
import { platformSampleLabels, providerLabels, searchErrorLabel, trendMetricLabels } from './locales.ts'
import { ProviderLogo } from './ProviderLogo.tsx'

type Locale = PropsLocale<'yuanbao-search'>
type TrendMetric = keyof typeof trendMetricLabels
const percent = new Intl.NumberFormat(undefined, { style: 'percent', maximumFractionDigits: 1 })
const dateTime = new Intl.DateTimeFormat(undefined, { timeZone: 'Asia/Shanghai', dateStyle: 'short', timeStyle: 'short' })

function rate(count: number | null, total: number): number | null {
  return count === null || total === 0 ? null : count / total
}

function formatRate(value: number | null): string {
  return value === null ? '—' : percent.format(value)
}

function trendValue(metrics: ExposureMetrics, metric: TrendMetric): number | null {
  switch (metric) {
    case 'hitRate': return rate(metrics.matches, metrics.results)
    case 'officialResultRate': return rate(metrics.official, metrics.results)
    case 'independentSources': return metrics.sources
    case 'results': return metrics.results
  }
}

function PlatformStatus({ t, sample }: Locale & { sample: PlatformSample }): ReactNode {
  return <span className="yb-sample-status" data-state={sample.state}
    title={sample.error ? t(searchErrorLabel(sample.provider, sample.error)) : undefined}>
    <ProviderLogo t={t} provider={sample.provider} />
    <span>{t(platformSampleLabels[sample.state])}</span>
  </span>
}

/** Show the latest comparable keyword samples and their underlying daily platform outcomes.
 * @param props - Project, localized copy and revision of searches completed in this view.
 * @returns Keyword filters, overview, and the selected sample's trend.
 */
export function KeywordReport({ t, project, revision }: Locale & { project: GeoProject; revision: number }): ReactNode {
  const [days, setDays] = useState('30')
  const [query, setQuery] = useState('')
  const [cursors, setCursors] = useState<RunId[]>([])
  const [page, setPage] = useState<KeywordReportPage>()
  const [selected, setSelected] = useState<RunId>()
  const [error, setError] = useState<SearchError>()
  const [attempt, setAttempt] = useState(0)
  const trendPanel = useRef<HTMLDivElement>(null)
  const before = cursors.at(-1)
  useEffect(() => {
    const controller = new AbortController()
    setError(undefined)
    setPage(undefined)
    void keywordReport({ projectId: project.id, days, query, before }, controller.signal).then(report => {
      if (!controller.signal.aborted) setPage(report)
    }, reason => {
      if (!controller.signal.aborted) setError(reason instanceof ApiError ? reason.code : 'historyUnavailable')
    })
    return () => { controller.abort() }
  }, [project, days, query, before, revision, attempt])

  const active = page?.samples.find(sample => sample.id === selected) ?? page?.samples[0]
  function apply(event: FormEvent<HTMLFormElement>): void {
    event.preventDefault()
    setQuery(String(new FormData(event.currentTarget).get('query') ?? '').trim())
    setCursors([])
  }
  return <div className="yb-keyword-report">
    <section className="yb-report-card" aria-busy={page === undefined && error === undefined}>
      <div className="yb-section-head"><div><h2>{t('keywordOverview')}</h2></div></div>
      <form className="yb-report-controls" onSubmit={apply}>
        <label><span>{t('samplePeriod')}</span><select value={days} onChange={event => {
          setDays(event.target.value); setCursors([])
        }}>
          <option value="7">{t('days7')}</option><option value="30">{t('days30')}</option><option value="90">{t('days90')}</option>
        </select></label>
        <label><span>{t('keywordFilter')}</span><Input name="query" maxLength={1500} /></label>
        <Button type="submit" variant="outline">{t('keywordFilterApply')}</Button>
      </form>
      {error ? <div className="yb-actions"><p className="yb-error" role="alert">{t(error)}</p>
        <Button type="button" variant="outline" onClick={() => { setAttempt(value => value + 1) }}>{t('retry')}</Button></div>
        : page?.samples.length ? <>
          <div className="yb-report-scroll">
            <table className="yb-report-table" aria-label={t('keywordOverview')}>
              <thead><tr>{[t('query'), t('sampleDate'), t('hitRate'), t('bestRank'), t('independentSources'),
                t('officialResultRate'), t('sampleStatus')].map(label => <th key={label} scope="col">{label}</th>)}</tr></thead>
              <tbody>{page.samples.map(sample => <tr key={sample.id} data-selected={sample.id === active?.id}>
                <th scope="row">
                  <Button type="button" variant="ghost" aria-pressed={sample.id === active?.id} onClick={() => {
                    setSelected(sample.id)
                    trendPanel.current?.focus({ preventScroll: true })
                    trendPanel.current?.scrollIntoView({ block: 'start' })
                  }}>
                    {sample.query}
                  </Button>
                  <small>{t('matchTarget')} {sample.matchTerm}</small>
                  <small>{sample.scope === 'all' ? t('allPlatforms') : t(providerLabels[sample.scope])}
                    {sample.scope === 'all' && typeof sample.parameters?.count === 'number' && <> · {sample.parameters.count} · {
                      t(sample.parameters.publishedWithin === 'oneYear' ? 'pastYear' : 'anytime')}</>}</small>
                </th>
                <td><time dateTime={new Date(sample.createdAt).toISOString()}>{dateTime.format(sample.createdAt)}</time></td>
                <td>{formatRate(rate(sample.metrics.matches, sample.metrics.results))}
                  {sample.metrics.results > 0 && <small>{sample.metrics.matches} / {sample.metrics.results}</small>}</td>
                <td>{sample.metrics.bestRank === null ? '—' : `#${sample.metrics.bestRank}`}</td>
                <td>{sample.metrics.sources}</td>
                <td>{formatRate(rate(sample.metrics.official, sample.metrics.results))}
                  {sample.metrics.official !== null && sample.metrics.results > 0 && <small>{sample.metrics.official} / {sample.metrics.results}</small>}</td>
                <td><div className="yb-sample-platforms">{sample.platforms.map(platform => <PlatformStatus key={platform.provider} t={t} sample={platform} />)}</div></td>
              </tr>)}</tbody>
            </table>
          </div>
        </> : <p className="yb-empty" role="status">{t(page ? 'noKeywordSamples' : 'loading')}</p>}
      {(cursors.length > 0 || page?.next) && <div className="yb-actions yb-pagination">
        <Button type="button" variant="outline" disabled={!page || cursors.length === 0}
          onClick={() => { setCursors(list => list.slice(0, -1)) }}>{t('newerRuns')}</Button>
        <Button type="button" variant="outline" disabled={!page?.next} onClick={() => {
          const next = page?.next
          if (next) setCursors(list => [...list, next])
        }}>{t('olderRuns')}</Button>
      </div>}
    </section>
    {active && <div ref={trendPanel} tabIndex={-1} className="yb-trend-panel">
      <Trend key={active.id} t={t} project={project} sample={active} days={days} />
    </div>}
  </div>
}

function Trend({ t, project, sample, days }: Locale & { project: GeoProject; sample: KeywordSample; days: string }): ReactNode {
  const [provider, setProvider] = useState((sample.platforms.find(item => item.state === 'results') ?? sample.platforms[0])?.provider)
  const [metric, setMetric] = useState<TrendMetric>('hitRate')
  const [points, setPoints] = useState<KeywordTrendPoint[]>()
  const [error, setError] = useState<SearchError>()
  const [attempt, setAttempt] = useState(0)
  useEffect(() => {
    const controller = new AbortController()
    setError(undefined)
    void keywordTrend(project.id, days, sample.id, controller.signal).then(result => {
      if (!controller.signal.aborted) setPoints(result)
    }, reason => {
      if (!controller.signal.aborted) setError(reason instanceof ApiError ? reason.code : 'historyUnavailable')
    })
    return () => { controller.abort() }
  }, [project, days, sample.id, attempt])

  const values = (points ?? []).map(point => {
    const platform = point.platforms.find(item => item.provider === provider)
    return { date: point.date, platform, value: platform?.metrics ? trendValue(platform.metrics, metric) : null }
  })
  const isRate = metric === 'hitRate' || metric === 'officialResultRate'
  const max = isRate ? 1 : Math.max(1, ...values.map(item => item.value ?? 0))
  const formatValue = (value: number | null) => isRate ? formatRate(value) : value ?? '—'
  return <section className="yb-report-card">
    <div className="yb-section-head"><div><h2>{t('keywordTrend')}</h2><p>{sample.query}{sample.matchTerm !== sample.query && <> · {sample.matchTerm}</>}</p></div></div>
    {sample.parameters && <details className="yb-snippet yb-history-parameters">
      <summary>{t('historyParameters')}</summary><pre>{JSON.stringify(sample.parameters, null, 2)}</pre>
    </details>}
    <div className="yb-report-controls">
      <label><span>{t('providers')}</span><select value={provider} onChange={event => {
        setProvider(sample.platforms.find(item => item.provider === event.target.value)?.provider)
      }}>
        {sample.platforms.map(item => <option key={item.provider} value={item.provider}>{t(providerLabels[item.provider])}</option>)}
      </select></label>
      <label><span>{t('trendMetric')}</span><select value={metric} onChange={event => {
        const key = (Object.keys(trendMetricLabels) as TrendMetric[]).find(item => item === event.target.value)
        if (key) setMetric(key)
      }}>
        {(Object.keys(trendMetricLabels) as TrendMetric[]).map(key => <option key={key} value={key}>{t(trendMetricLabels[key])}</option>)}
      </select></label>
    </div>
    {error ? <div className="yb-actions"><p className="yb-error" role="alert">{t(error)}</p>
      <Button type="button" variant="outline" onClick={() => { setAttempt(value => value + 1) }}>{t('retry')}</Button></div>
      : values.length > 0 ? <>
        <div className="yb-report-scroll" aria-hidden="true">
          <div className="yb-trend-bars">{values.map(item => <div key={item.date} className="yb-trend-column">
            <span>{formatValue(item.value)}</span>
            <div className="yb-trend-track">
              {item.value !== null && <div className="yb-trend-bar" style={{ height: `${(item.value / max) * 100}%` }} />}
            </div>
            <time dateTime={item.date}>{item.date.slice(5)}</time>
          </div>)}</div>
        </div>
        <div className="yb-report-scroll"><table className="yb-report-table" aria-label={t('keywordTrend')}>
          <thead><tr><th scope="col">{t('sampleDate')}</th><th scope="col">{t(trendMetricLabels[metric])}</th>
            <th scope="col">{t('sampleStatus')}</th></tr></thead>
          <tbody>{values.map(item => <tr key={item.date}>
            <th scope="row"><time dateTime={item.date}>{item.date}</time></th><td>{formatValue(item.value)}</td>
            <td>{item.platform && <PlatformStatus t={t} sample={item.platform} />}</td>
          </tr>)}</tbody>
        </table></div>
      </> : <p className="yb-empty" role="status">{t(points ? 'noKeywordSamples' : 'loading')}</p>}
  </section>
}
