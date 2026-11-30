/** Present one normalized result in the current search or a saved run. */
import type { PropsLocale } from '@deepseek-ai/dsh-client-ui-slots'
import type { ReactNode } from 'react'
import type { Provider, SearchResult } from '../types.ts'
import { baiduResourceLabels } from './BaiduFilters.tsx'
import { hostname, matchesBrand } from '../matching.ts'
import { PagePreview } from './PagePreview.tsx'
import { ProviderLogo } from './ProviderLogo.tsx'

function snippetOf(result: SearchResult): string {
  return (result.content || result.passage).replace(/<[^>]*>/g, '').trim()
}

/** Render a full result or a compact row in the cross-platform comparison.
 * @param props - Normalized result and search context.
 * @returns A ranked result row.
 */
export function RankedResult({ t, result, brand, provider, comparison }: PropsLocale<'yuanbao-search'> & {
  result: SearchResult; brand: string; provider: Provider; comparison?: boolean
}): ReactNode {
  const isDeepSeek = provider === 'deepseek'
  const showsContent = provider === 'doubao' || provider === 'kimi' || provider === 'baidu'
  const matched = matchesBrand(result, brand)
  const domain = hostname(result.url)
  const resource = result.resourceType ? t(baiduResourceLabels[result.resourceType]) : ''
  const title = result.url ? <a href={result.url} target="_blank" rel="noreferrer">{result.title || result.url}</a> : result.title || t('untitled')
  const content = <>
    {result.image && <>
      <a href={result.videoUrl || (result.resourceType === 'video' && result.url) || result.image.url}
        target="_blank" rel="noreferrer" className="yb-image-link">
        <img src={result.image.url} alt={result.title || t('doubaoImages')} loading="lazy" referrerPolicy="no-referrer" />
      </a>
      {result.image.width && result.image.height && <span className="yb-muted">{result.image.width} × {result.image.height}</span>}
    </>}
    {result.videoUrl && <a className="yb-link" href={result.videoUrl} target="_blank" rel="noreferrer">{t('baiduOpenVideo')}</a>}
    {!comparison && (isDeepSeek || showsContent) && result.passage && <p className="yb-snippet-text">{result.passage}</p>}
    {showsContent && result.summary && <details className="yb-snippet"><summary>{t('longSummary')}</summary><p>{result.summary}</p></details>}
    {showsContent && result.content && <details className="yb-snippet yb-page-content">
      <summary>{t('showPage')}</summary><pre>{result.content}</pre>
    </details>}
    {!showsContent && snippetOf(result) && (!isDeepSeek || result.content) && <details className="yb-snippet"><summary>{t(isDeepSeek ? 'longSummary' : 'snippet')}</summary><p>{snippetOf(result)}</p></details>}
    {isDeepSeek && result.url && <PagePreview key={result.url} url={result.url} t={t} />}
    {result.links.length > 0 && <ul className="yb-attachments">{result.links.map((link, index) => <li key={`${link.url}-${index}`}><a href={link.url} target="_blank" rel="noreferrer">{link.title}</a></li>)}</ul>}
  </>
  const scores = <>
    {result.score !== undefined && <span>{t(isDeepSeek ? 'rerankScore' : 'relevance')} <b>{result.score.toFixed(2)}{isDeepSeek && '/3'}</b></span>}
    {result.authority !== undefined && <span>{t('authority')} <b>{result.authority}/{isDeepSeek ? 4 : 5}</b></span>}
    {result.authorityLabel && <span>{t('authority')} <b>{result.authorityLabel}</b></span>}
    {result.authorityScore !== undefined && <span>{t('authority')} <b>{result.authorityScore.toFixed(2)}</b></span>}
  </>

  if (comparison) {
    const preview = result.passage || result.summary || snippetOf(result)
    const hasDetails = Boolean(isDeepSeek && result.url || result.image || result.videoUrl || result.links.length
      || result.summary || result.content || result.score !== undefined || result.authority !== undefined
      || result.authorityLabel || result.authorityScore !== undefined)
    return <li value={result.rank} className={matched ? 'yb-hit' : undefined}>
      <span className="yb-rank" aria-label={`${t('rank')} ${result.rank}`}>#{String(result.rank).padStart(2, '0')}</span>
      <span className="yb-compare-provider"><ProviderLogo t={t} provider={provider} /></span>
      <div className="yb-result-main">
        <div className="yb-result-meta yb-compare-inline">{[domain, result.date, resource].filter(Boolean).join(' · ')}</div>
        <h3>{title}</h3>
        {preview && <p className="yb-compare-preview yb-muted">{preview}</p>}
        {hasDetails && <details className="yb-snippet">
          <summary>{t('resultDetails')}</summary>
          {content}
          <div className="yb-compare-scores">{scores}</div>
        </details>}
      </div>
      <span className="yb-compare-domain">{domain || '—'}</span>
      <span className="yb-compare-date">{result.date || '—'}</span>
      <span className="yb-compare-match">{matched && <span className="yb-badge">{t('matched')}</span>}</span>
    </li>
  }

  return <li value={result.rank} className={matched ? 'yb-hit' : undefined}>
    <span className="yb-rank" aria-label={`${t('rank')} ${result.rank}`}>{String(result.rank).padStart(2, '0')}</span>
    <div className="yb-result-main">
      <div className="yb-result-meta">{[result.site || domain, result.date, resource].filter(Boolean).join(' · ')}</div>
      <h3>{title}</h3>
      {content}
    </div>
    <div className="yb-scores">
      {matched && <span className="yb-badge">{t('matched')}</span>}
      {scores}
    </div>
  </li>
}
