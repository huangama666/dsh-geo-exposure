/** Compare completed GEO results across platforms and revisit saved searches. */
import { Button } from '@deepseek-ai/dsh-client-ui-primitives'
import type { PropsLocale } from '@deepseek-ai/dsh-client-ui-slots'
import { useRef, useState, type ReactNode } from 'react'
import { isOfficialHost } from '../domains.ts'
import type { Provider, ResultGroup, SearchResult } from '../types.ts'
import { providerLabels, searchErrorLabel } from './locales.ts'
import { hostname, matchesBrand } from '../matching.ts'
import { ProviderLogo } from './ProviderLogo.tsx'
import { RankedResult } from './RankedResult.tsx'

const RANKS = Array.from({ length: 10 }, (_, index) => index + 1)
const PAGE_SIZE = 20

type Row = { provider: Provider; result: SearchResult; source: string; matched: boolean }

function exportJson(groups: ResultGroup[]): void {
  const url = URL.createObjectURL(new Blob([JSON.stringify(groups, null, 2)], { type: 'application/json' }))
  const link = document.createElement('a')
  link.href = url
  link.download = 'geo-search-results.json'
  link.click()
  setTimeout(() => { URL.revokeObjectURL(url) }, 0)
}

/** Present exposure metrics, rank comparisons, top sources, and the original results.
 * @param props - Query, tracked brand and provider results from the Host.
 * @returns A comparison view that also supports single-provider history.
 */
export function ExposureResults({ t, query, brand, groups, matchTerm, officialDomains }: PropsLocale<'yuanbao-search'> & {
  query: string; brand: string; groups: ResultGroup[]; matchTerm?: string; officialDomains: readonly string[]
}): ReactNode {
  const [platform, setPlatform] = useState('')
  const [source, setSource] = useState('')
  const [onlyMatches, setOnlyMatches] = useState(false)
  const [page, setPage] = useState(0)
  const detailHeading = useRef<HTMLHeadingElement>(null)
  const target = matchTerm ?? (brand.trim() || query.trim())
  const rows: Row[] = groups.flatMap(group => group.results.map(result => ({
    provider: group.provider, result, source: hostname(result.url), matched: matchesBrand(result, target),
  })))
  const matches = rows.filter(row => row.matched)
  const official = rows.filter(row => isOfficialHost(row.source, officialDomains)).length
  const matchedByProvider = new Map<Provider, number>()
  for (const match of matches) matchedByProvider.set(match.provider, (matchedByProvider.get(match.provider) ?? 0) + 1)
  const failures = groups.filter(group => group.error !== undefined)
  const sourceCounts = new Map<string, number>()
  for (const row of rows) {
    if (row.source) sourceCounts.set(row.source, (sourceCounts.get(row.source) ?? 0) + 1)
  }
  const sources = [...sourceCounts].sort(([left, a], [right, b]) => b - a || left.localeCompare(right))
  const metrics = [
    { label: t('results'), value: rows.length, highlight: false },
    { label: t('matches'), value: matches.length, highlight: matches.length > 0 },
    { label: t('hitRate'), value: rows.length === 0 ? t('noReturnedResult')
      : new Intl.NumberFormat(undefined, { style: 'percent', maximumFractionDigits: 2 }).format(matches.length / rows.length), highlight: false },
    { label: t('matchedPlatforms'), value: `${matchedByProvider.size} / ${groups.length}`, highlight: false },
    { label: t('bestRank'), value: matches.length ? `#${Math.min(...matches.map(row => row.result.rank))}` : t('unmatched'), highlight: matches.length > 0 },
    ...(officialDomains.length > 0 ? [{ label: t('officialResultRate'), value: rows.length === 0 ? t('noReturnedResult')
      : new Intl.NumberFormat(undefined, { style: 'percent', maximumFractionDigits: 1 }).format(official / rows.length), highlight: false }] : []),
  ]
  const filtered = rows.filter(row => (!platform || row.provider === platform) && (!source || row.source === source)
    && (!onlyMatches || row.matched))
  const pages = Math.ceil(filtered.length / PAGE_SIZE)

  return <div className="yb-exposure">
    <div className="yb-section-head">
      <h2>{t('overview')}</h2>
      <Button type="button" variant="outline" className="yb-intent" onClick={() => { exportJson(groups) }}>{t('exportJson')}</Button>
    </div>
    <dl className="yb-metrics" data-official={officialDomains.length > 0}>{metrics.map(({ label, value, highlight }) => <div key={label}>
      <dt>{label}</dt><dd className={highlight ? 'yb-metric-hit' : undefined}>{value}</dd>
    </div>)}</dl>
    {failures.length > 0 && <details className="yb-provider-errors" open={rows.length === 0}>
      <summary>{t('providerFailures')} ({failures.length} / {groups.length})</summary>
      <ul>{failures.map(group => <li key={group.provider}>
        <strong>{t(providerLabels[group.provider])}</strong>
        {group.error && <span>{t(searchErrorLabel(group.provider, group.error))}</span>}
        {group.requestId && <small>{t('request')} {group.requestId}</small>}
      </li>)}</ul>
    </details>}
    {rows.length > 0 ? <>
      <div className="yb-insights">
        <section className="yb-insight">
          <div className="yb-section-head"><h3>{t('topRanks')}</h3>
            <span className="yb-legend"><span>{t('unmatched')}</span><span>{t('matched')}</span>
              <span>{t('noReturnedResult')}</span></span>
          </div>
          <div className="yb-rank-scroll">
            <table className="yb-rank-table" aria-label={t('topRanks')}>
              <thead><tr><th scope="col">{t('providers')}</th>{RANKS.map(rank => <th key={rank} scope="col">{rank}</th>)}
                <th scope="col">{t('topRankHits')}</th></tr></thead>
              <tbody>{groups.map(group => {
                const ranked = new Map(group.results.map(result => [result.rank, result]))
                const topHits = group.results.filter(result => result.rank <= RANKS.length && matchesBrand(result, target)).length
                return <tr key={group.provider}><th scope="row"><ProviderLogo t={t} provider={group.provider} /></th>
                  {RANKS.map(rank => {
                    const result = ranked.get(rank)
                    const hit = result !== undefined && matchesBrand(result, target)
                    return <td key={rank}><span data-rank-state={hit ? 'match' : result ? 'result' : 'empty'}
                      title={result?.title} role="img" aria-label={hit ? t('matched') : result ? t('unmatched') : t('noReturnedResult')}>
                      {!result && '–'}</span></td>
                  })}
                  <td className="yb-rank-count">{topHits}</td>
                </tr>
              })}</tbody>
            </table>
          </div>
        </section>
        <section className="yb-insight">
          <div className="yb-section-head"><h3>{t('leadingSources')}</h3></div>
          {sources.length > 0 ? <ol className="yb-source-list">{sources.slice(0, 6).map(([domain, count]) => <li key={domain}>
            <button type="button" aria-pressed={source === domain} onClick={() => {
              setSource(source === domain ? '' : domain)
              setPage(0)
              detailHeading.current?.focus()
            }}>
              <span>{domain}</span>
              <meter min={0} max={sources[0]?.[1] ?? count} value={count} aria-hidden="true" />
              <strong>{count}</strong>
            </button>
          </li>)}</ol> : <p className="yb-muted">{t('empty')}</p>}
        </section>
      </div>
      <section className="yb-result-details">
        <div className="yb-section-head"><h2 ref={detailHeading} tabIndex={-1}>{t('resultDetails')}</h2>
          <span className="yb-muted">{filtered.length} / {rows.length}</span>
        </div>
        <div className="yb-result-filters">
          <label><span>{t('providers')}</span><select value={platform} onChange={event => { setPlatform(event.target.value); setPage(0) }}>
            <option value="">{t('allPlatforms')}</option>
            {groups.map(group => <option key={group.provider} value={group.provider}>{t(providerLabels[group.provider])}</option>)}
          </select></label>
          <label><span>{t('sourceDomain')}</span><select value={source} onChange={event => { setSource(event.target.value); setPage(0) }}>
            <option value="">{t('allSources')}</option>
            {sources.map(([domain]) => <option key={domain}>{domain}</option>)}
          </select></label>
          <label className="yb-checkbox"><input type="checkbox" checked={onlyMatches}
            onChange={event => { setOnlyMatches(event.target.checked); setPage(0) }} />{t('matchedOnly')}</label>
        </div>
        {filtered.length > 0 ? <>
          <div className="yb-compare-head" aria-hidden="true">
            <span>{t('rank')}</span><span>{t('providers')}</span><span>{t('resultTitle')}</span>
            <span>{t('sourceDomain')}</span><span>{t('resultDate')}</span><span>{t('rankHits')}</span>
          </div>
          <ol className="yb-list yb-compare-list">{filtered.slice(page * PAGE_SIZE, (page + 1) * PAGE_SIZE).map(row => <RankedResult
            key={`${row.provider}-${row.result.rank}`} t={t} result={row.result} brand={target} provider={row.provider} comparison />)}</ol>
        </>
          : <p className="yb-empty" role="status">{t('noFilteredResults')}</p>}
        {pages > 1 && <div className="yb-actions yb-pagination">
          <Button type="button" variant="outline" disabled={page === 0} onClick={() => { setPage(page - 1) }}>{t('prev')}</Button>
          <span>{page + 1} / {pages}</span>
          <Button type="button" variant="outline" disabled={page + 1 >= pages} onClick={() => { setPage(page + 1) }}>{t('next')}</Button>
        </div>}
      </section>
    </> : <p className="yb-empty" role="status">{t('empty')}</p>}
  </div>
}
