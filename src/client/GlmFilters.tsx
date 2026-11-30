/** BigModel filters adapt to the capabilities of the selected engine. */
import { Input } from '@deepseek-ai/dsh-client-ui-primitives'
import type { PropsLocale } from '@deepseek-ai/dsh-client-ui-slots'
import { useState, type ReactNode } from 'react'
import { GLM_CONTENT_SIZES, GLM_ENGINES, GLM_RECENCY, GLM_SOGOU_COUNTS, glmAllowsCount, type GlmSearchInput } from '../glm-options.ts'

/** Render the GLM-specific options within the search form.
 * @param props - Localized field labels and option names.
 * @returns Engine, date, domain, count, and summary controls.
 */
export function GlmFilters({ t, quark }: PropsLocale<'yuanbao-search'> & { quark: boolean }): ReactNode {
  const [engine, setEngine] = useState<GlmSearchInput['search_engine']>(quark ? 'search_pro_quark' : 'search_std')
  const [recency, setRecency] = useState<NonNullable<GlmSearchInput['search_recency_filter']>>('noLimit')
  const [domain, setDomain] = useState('')
  const countDisabled = !glmAllowsCount(engine, domain, recency)
  const engines = quark ? ['search_pro_quark'] as const : GLM_ENGINES.filter(value => value !== 'search_pro_quark')
  return <>
    <div className="yb-filter-grid yb-glm-filters">
      <label><span>{t('glmEngine')}</span>
        <select name="glmEngine" value={engine} disabled={quark} onChange={(event) => {
          const selected = engines.find(value => value === event.target.value)
          if (selected) setEngine(selected)
        }}>{engines.map(value => <option key={value} value={value}>{t(value)}</option>)}</select>
      </label>
      <label><span>{t('freshness')}</span>
        <select name="glmRecency" value={recency} onChange={(event) => {
          const selected = GLM_RECENCY.find(value => value === event.target.value)
          if (selected) setRecency(selected)
        }}>{GLM_RECENCY.map(value => <option key={value} value={value}>{t(value)}</option>)}</select>
      </label>
      <label><span>{t('glmContentSize')}</span>
        <select name="glmContentSize" defaultValue="medium">{GLM_CONTENT_SIZES.map(value => <option key={value} value={value}>{t(value)}</option>)}</select>
      </label>
      <label><span>{t('count')}</span>
        {engine === 'search_pro_sogou'
          ? <select name="glmCount" defaultValue="10" disabled={countDisabled} title={countDisabled ? t(quark ? 'glmQuarkLimit' : 'glmCombinedLimit') : undefined}>
            {GLM_SOGOU_COUNTS.map(count => <option key={count}>{count}</option>)}
          </select>
          : <Input name="glmCount" type="number" min={1} max={50} step={1} defaultValue={10} required disabled={countDisabled}
            title={countDisabled ? t(quark ? 'glmQuarkLimit' : 'glmCombinedLimit') : undefined} />}
      </label>
      <label className="yb-site"><span>{t('glmDomain')}</span>
        <Input name="glmDomain" value={domain} onChange={(event) => { setDomain(event.target.value) }} placeholder={t('siteHint')}
          maxLength={253} disabled={quark} title={quark ? t('glmQuarkLimit') : undefined} />
      </label>
    </div>
  </>
}

/** Read the enabled GLM form fields into the upstream request.
 * @param query - Trimmed search query.
 * @param read - Reader for text fields.
 * @param intent - Whether to run intent detection before searching.
 * @param quark - Whether the dedicated Quark tab fixes the engine.
 * @returns Search request carrying the applicable filters.
 */
export function glmInput(query: string, read: (name: string) => string, intent: boolean, quark: boolean): GlmSearchInput {
  const engine = quark ? 'search_pro_quark' : GLM_ENGINES.find(value => value !== 'search_pro_quark' && value === read('glmEngine')) ?? 'search_std'
  const recency = GLM_RECENCY.find(value => value === read('glmRecency'))
  const size = GLM_CONTENT_SIZES.find(value => value === read('glmContentSize'))
  const domain = read('glmDomain')
  const count = read('glmCount')
  return {
    search_query: query, search_engine: engine, search_intent: intent,
    ...(count ? { count: Number(count) } : {}),
    ...(domain ? { search_domain_filter: domain } : {}),
    ...(recency && recency !== 'noLimit' ? { search_recency_filter: recency } : {}),
    ...(size ? { content_size: size } : {}),
  }
}
