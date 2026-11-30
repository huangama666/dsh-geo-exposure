/** Edition-specific controls for Qianfan Baidu search. */
import { Input } from '@deepseek-ai/dsh-client-ui-primitives'
import type { PropsLocale } from '@deepseek-ai/dsh-client-ui-slots'
import { useState, type ReactNode } from 'react'
import { BAIDU_EDITIONS, BAIDU_IMAGE_FILTERS, BAIDU_RECENCY, BAIDU_REGIONS, BAIDU_RESOURCE_LIMITS, type BaiduSearchInput } from '../baidu-options.ts'

const editionLabels = { standard: 'standard', turbo: 'baiduTurbo', pro: 'flagship' } as const
const regionLabels = { domestic: 'baiduDomestic', abroad: 'baiduAbroad', auto: 'baiduAutoRegion' } as const
const recencyLabels = { week: 'd7', month: 'd30', semiyear: 'baiduHalfYear', year: 'oneYear' } as const
const imageOptions = {
  size: [[4, 'baiduSmallImage'], [5, 'baiduMediumImage'], [6, 'baiduLargeImage'], [7, 'baiduExtraLargeImage']],
  ratio: [[1, 'baiduTallImage'], [2, 'doubaoPortrait'], [3, 'doubaoSquare'], [4, 'doubaoLandscape'], [5, 'baiduWideImage']],
  format: [[2, 'bmp'], [3, 'jpg'], [4, 'png'], [5, 'jpeg'], [6, 'gif']],
} as const

/** Localized names for mixed Baidu search result types. */
export const baiduResourceLabels = { web: 'web', video: 'baiduVideo', image: 'doubaoImages', aladdin: 'baiduAladdin' } as const

/** Render Qianfan's search options and show only controls supported by the selected edition.
 * @param props - Localized field labels.
 * @returns Edition, content type, and search filter controls.
 */
export function BaiduFilters({ t }: PropsLocale<'yuanbao-search'>): ReactNode {
  const [edition, setEdition] = useState<BaiduSearchInput['edition']>('standard')
  const [window, setWindow] = useState('')
  const [images, setImages] = useState(0)
  const [aladdin, setAladdin] = useState(0)
  return <>
    <div className="yb-doubao-grid">
      <label><span>{t('baiduEdition')}</span>
        <select name="baiduEdition" value={edition} onChange={(event) => {
          const selected = BAIDU_EDITIONS.find(value => value === event.target.value)
          if (selected) setEdition(selected)
        }}>{BAIDU_EDITIONS.map(value => <option key={value} value={value}>{t(editionLabels[value])}</option>)}</select>
      </label>
      <label><span>{t('freshness')}</span>
        <select name="baiduRecency" value={window} onChange={(event) => { setWindow(event.target.value) }}>
          <option value="">{t('anytime')}</option>
          {BAIDU_RECENCY.map(value => <option key={value} value={value}>{t(recencyLabels[value])}</option>)}
          <option value="custom">{t('doubaoCustomDates')}</option>
        </select>
      </label>
      {edition === 'turbo' && <label><span>{t('baiduRegion')}</span>
        <select name="baiduRegion" defaultValue="domestic">
          {BAIDU_REGIONS.map(value => <option key={value} value={value}>{t(regionLabels[value])}</option>)}
        </select>
      </label>}
      {window === 'custom' && <>
        <label><span>{t('doubaoDateStart')}</span><Input name="baiduStart" type="date" required /></label>
        <label><span>{t('doubaoDateEnd')}</span><Input name="baiduEnd" type="date" required /></label>
      </>}
    </div>
    <fieldset className="yb-doubao-shapes">
      <legend>{t('count')}</legend>
      <div className="yb-doubao-grid">
        <label><span>{t('web')}</span><Input name="baidu_web" type="number" min={edition === 'standard' ? 0 : 1} max={BAIDU_RESOURCE_LIMITS.web}
          step={1} defaultValue={20} required /></label>
        {edition === 'standard' && <>
          <label><span>{t('baiduVideo')}</span><Input name="baidu_video" type="number" min={0} max={BAIDU_RESOURCE_LIMITS.video} step={1} defaultValue={0} /></label>
          <label><span>{t('doubaoImages')}</span><Input name="baidu_image" type="number" min={0} max={BAIDU_RESOURCE_LIMITS.image} step={1}
            value={images} onChange={(event) => { setImages(Number(event.target.value)) }} /></label>
          <label><span>{t('baiduAladdin')}</span><Input name="baidu_aladdin" type="number" min={0} max={BAIDU_RESOURCE_LIMITS.aladdin} step={1}
            value={aladdin} onChange={(event) => { setAladdin(Number(event.target.value)) }} /></label>
        </>}
      </div>
    </fieldset>
    <div className="yb-query-grid">
      <label><span>{t('includeSites')}</span><Input name="baiduSites" placeholder={t('domainsHint')} maxLength={25400} /></label>
      <label><span>{t('excludeSites')}</span><Input name="baiduBlocks" placeholder={t('domainsHint')} maxLength={25400} /></label>
    </div>
    {edition === 'standard' && images > 0 && <fieldset className="yb-doubao-shapes">
      <legend>{t('baiduImageFilters')}</legend>
      <div className="yb-doubao-grid">
        {([
          ['size', 'baiduImageSize'], ['ratio', 'baiduImageRatio'], ['format', 'baiduImageFormat'],
        ] as const).map(([field, label]) => <label key={field}><span>{t(label)}</span>
          <select name={`baiduImage_${field}`} defaultValue="">
            <option value="">{t('baiduUnrestricted')}</option>
            {imageOptions[field].map(([value, name]) => <option key={value} value={value}>{t(name)}</option>)}
          </select>
        </label>)}
        <label><span>{t('baiduSimilarity')}</span><Input name="baiduSimilarity" type="number" min={0} max={1} step="any" /></label>
      </div>
    </fieldset>}
    <details className="yb-doubao-advanced">
      <summary>{t('doubaoAdvanced')}</summary>
      <div className="yb-actions">
        <label className="yb-checkbox"><input name="baiduRewrite" type="checkbox" />{t('doubaoRewrite')}</label>
        <label className="yb-checkbox"><input name="baiduSafe" type="checkbox" />{t('baiduSafe')}</label>
        {edition === 'pro' && <label className="yb-checkbox"><input name="baiduDeep" type="checkbox" />{t('baiduDeep')}</label>}
      </div>
      <div className="yb-doubao-grid">
        <label><span>{t('baiduCity')}</span><Input name="baiduCity" placeholder={t('baiduCityHint')} maxLength={100} /></label>
        <label><span>{t('baiduConfigId')}</span><Input name="baiduConfigId" maxLength={256} /></label>
        {edition !== 'standard' && <label><span>{t('baiduChunks')}</span>
          <Input name="baiduChunks" type="number" min={1} max={3} step={1} defaultValue={3} />
        </label>}
      </div>
    </details>
  </>
}

/** Read the enabled Baidu form options for Host validation.
 * @param query - Search text.
 * @param read - Reader for trimmed field values.
 * @param fields - Submitted checkbox and input fields.
 * @returns Options for the selected edition.
 */
export function baiduInput(query: string, read: (name: string) => string, fields: FormData): BaiduSearchInput {
  const edition = BAIDU_EDITIONS.find(value => value === read('baiduEdition')) ?? 'standard'
  const recency = BAIDU_RECENCY.find(value => value === read('baiduRecency'))
  const region = BAIDU_REGIONS.find(value => value === read('baiduRegion'))
  const domains = (name: string) => read(name).split(/[\s,，|]+/u).filter(Boolean)
  const sites = domains('baiduSites')
  const blocked = domains('baiduBlocks')
  const city = read('baiduCity')
  const configId = read('baiduConfigId')
  const chunks = read('baiduChunks')
  const similarity = read('baiduSimilarity')
  const image = Object.fromEntries(Object.keys(BAIDU_IMAGE_FILTERS).flatMap((field) => {
    const value = read(`baiduImage_${field}`)
    return value ? [[field, Number(value)]] : []
  }))
  return { query, edition, counts: Object.fromEntries(Object.keys(BAIDU_RESOURCE_LIMITS).map(type => [type, Number(read(`baidu_${type}`))])),
    ...(recency ? { recency } : {}), ...(region ? { region } : {}), ...(sites.length ? { sites } : {}),
    ...(blocked.length ? { blocked } : {}), ...(city ? { city } : {}), ...(configId ? { configId } : {}),
    ...(chunks ? { chunks: Number(chunks) } : {}),
    ...(read('baiduRecency') === 'custom' ? { dates: { start: read('baiduStart'), end: read('baiduEnd') } } : {}),
    ...(Object.keys(image).length || similarity ? { image: {
      ...image, ...(similarity ? { simi_threshold: Number(similarity) } : {}),
    } } : {}),
    safe: fields.has('baiduSafe'), rewrite: fields.has('baiduRewrite'), deep: fields.has('baiduDeep'),
  }
}
