/** Webpage and image controls for Doubao Custom search. */
import { Input } from '@deepseek-ai/dsh-client-ui-primitives'
import type { PropsLocale } from '@deepseek-ai/dsh-client-ui-slots'
import { useState, type ReactNode } from 'react'
import {
  DOUBAO_COUNT_LIMITS, DOUBAO_DOMAIN_LIMITS, DOUBAO_IMAGE_SHAPES, DOUBAO_INDUSTRIES, DOUBAO_WINDOWS,
  validDoubaoDomains, validDoubaoTimeRange, type DoubaoSearchInput,
} from '../doubao-options.ts'

const timeLabels = { OneDay: 'oneDay', OneWeek: 'oneWeek', OneMonth: 'oneMonth', OneYear: 'oneYear' } as const
const shapeLabels = { 横长方形: 'doubaoLandscape', 竖长方形: 'doubaoPortrait', 方形: 'doubaoSquare' } as const

/** Render the filters supported by the selected Doubao search type.
 * @param props - Localized search controls.
 * @returns Fields for the active search type.
 */
export function DoubaoFilters({ t }: PropsLocale<'yuanbao-search'>): ReactNode {
  const [kind, setKind] = useState<DoubaoSearchInput['SearchType']>('web')
  const [window, setWindow] = useState('')
  return <>
    <div className="yb-doubao-grid">
      <label><span>{t('doubaoSearchType')}</span>
        <select name="doubaoKind" value={kind} onChange={(event) => { setKind(event.target.value === 'image' ? 'image' : 'web') }}>
          <option value="web">{t('web')}</option><option value="image">{t('doubaoImages')}</option>
        </select>
      </label>
      <label><span>{t('count')}</span>
        <Input key={kind} name="doubaoCount" type="number" min={1} max={DOUBAO_COUNT_LIMITS[kind]} step={1}
          defaultValue={kind === 'web' ? 10 : 5} required />
      </label>
      {kind === 'web' && <>
        <label><span>{t('freshness')}</span>
          <select name="doubaoWindow" value={window} onChange={(event) => { setWindow(event.target.value) }}>
            <option value="">{t('anytime')}</option>
            {DOUBAO_WINDOWS.map(value => <option key={value} value={value}>{t(timeLabels[value])}</option>)}
            <option value="custom">{t('doubaoCustomDates')}</option>
          </select>
        </label>
        <label><span>{t('industry')}</span>
          <select name="doubaoIndustry" defaultValue="">
            <option value="">{t('allIndustries')}</option>
            {DOUBAO_INDUSTRIES.map(value => <option key={value} value={value}>{t(value)}</option>)}
          </select>
        </label>
        {window === 'custom' && <>
          <label><span>{t('doubaoDateStart')}</span><Input name="doubaoStart" type="date" required /></label>
          <label><span>{t('doubaoDateEnd')}</span><Input name="doubaoEnd" type="date" required /></label>
        </>}
      </>}
    </div>
    {kind === 'web' ? <>
      <div className="yb-query-grid">
        <label><span>{t('includeSites')}</span>
          <Input name="doubaoSites" placeholder={t('domainsHint')} maxLength={5080} />
        </label>
        <label><span>{t('excludeSites')}</span>
          <Input name="doubaoBlocks" placeholder={t('domainsHint')} maxLength={1270} />
        </label>
      </div>
      <details className="yb-doubao-advanced">
        <summary>{t('doubaoAdvanced')}</summary>
        <div className="yb-actions">
          <label className="yb-checkbox"><input name="doubaoAuthority" type="checkbox" />{t('doubaoAuthorityOnly')}</label>
          <label className="yb-checkbox"><input name="doubaoIcp" type="checkbox" />{t('doubaoIcp')}</label>
          <label className="yb-checkbox"><input name="doubaoNeedUrl" type="checkbox" />{t('doubaoNeedUrl')}</label>
          <label className="yb-checkbox"><input name="doubaoNeedContent" type="checkbox" />{t('doubaoNeedContent')}</label>
          <label className="yb-checkbox"><input name="doubaoRewrite" type="checkbox" />{t('doubaoRewrite')}</label>
        </div>
        <label><span>{t('doubaoContentFormat')}</span>
          <select name="doubaoFormat" defaultValue="text"><option value="text">{t('doubaoPlainText')}</option>
            <option value="markdown">{t('doubaoMarkdown')}</option></select>
        </label>
      </details>
    </> : <>
      <div className="yb-doubao-grid">
        {(['doubaoWidthMin', 'doubaoWidthMax', 'doubaoHeightMin', 'doubaoHeightMax'] as const).map(field => <label key={field}>
          <span>{t(field)}</span><Input name={field} type="number" min={1} step={1} />
        </label>)}
      </div>
      <fieldset className="yb-doubao-shapes">
        <legend>{t('doubaoShape')}</legend>
        <div className="yb-actions">
          {DOUBAO_IMAGE_SHAPES.map(shape => <label key={shape} className="yb-checkbox">
            <input name="doubaoShape" value={shape} type="checkbox" />{t(shapeLabels[shape])}
          </label>)}
          <label className="yb-checkbox"><input name="doubaoRewrite" type="checkbox" />{t('doubaoRewrite')}</label>
        </div>
      </fieldset>
    </>}
  </>
}

/** Translate the active fields into the Custom API request.
 * @param Query - Trimmed query text.
 * @param read - Reader for trimmed input values.
 * @param fields - Submitted form fields.
 * @returns A request or undefined for invalid domains, dates or image dimensions.
 */
export function doubaoInput(Query: string, read: (name: string) => string, fields: FormData): DoubaoSearchInput | undefined {
  const Count = Number(read('doubaoCount'))
  const QueryControl = { QueryRewrite: fields.has('doubaoRewrite') }
  if (read('doubaoKind') === 'image') {
    const shapes = fields.getAll('doubaoShape')
    const ImageShapes = DOUBAO_IMAGE_SHAPES.filter(shape => shapes.includes(shape))
    const ImageWidthMin = Number(read('doubaoWidthMin')) || undefined
    const ImageWidthMax = Number(read('doubaoWidthMax')) || undefined
    const ImageHeightMin = Number(read('doubaoHeightMin')) || undefined
    const ImageHeightMax = Number(read('doubaoHeightMax')) || undefined
    if ((ImageWidthMin ?? 0) > (ImageWidthMax ?? Infinity) || (ImageHeightMin ?? 0) > (ImageHeightMax ?? Infinity)) return undefined
    return { Query, Count, SearchType: 'image', QueryControl, Filter: {
      ...(ImageWidthMin === undefined ? {} : { ImageWidthMin }), ...(ImageWidthMax === undefined ? {} : { ImageWidthMax }),
      ...(ImageHeightMin === undefined ? {} : { ImageHeightMin }), ...(ImageHeightMax === undefined ? {} : { ImageHeightMax }),
      ...(ImageShapes.length ? { ImageShapes } : {}),
    } }
  }
  const window = read('doubaoWindow')
  const TimeRange = window === 'custom' ? `${read('doubaoStart')}..${read('doubaoEnd')}` : window
  const Sites = read('doubaoSites').split(/[\s,，|]+/u).filter(Boolean).join('|')
  const BlockHosts = read('doubaoBlocks').split(/[\s,，|]+/u).filter(Boolean).join('|')
  if ((TimeRange && !validDoubaoTimeRange(TimeRange)) || (Sites && !validDoubaoDomains(Sites, DOUBAO_DOMAIN_LIMITS.Sites))
    || (BlockHosts && !validDoubaoDomains(BlockHosts, DOUBAO_DOMAIN_LIMITS.BlockHosts))) return undefined
  const Industry = DOUBAO_INDUSTRIES.find(value => value === read('doubaoIndustry'))
  return { Query, Count, SearchType: 'web', QueryControl, ...(TimeRange ? { TimeRange } : {}), ...(Industry ? { Industry } : {}),
    ContentFormats: read('doubaoFormat') === 'markdown' ? 'markdown' : 'text', Filter: {
      ...(Sites ? { Sites } : {}), ...(BlockHosts ? { BlockHosts } : {}),
      NeedContent: fields.has('doubaoNeedContent'), NeedUrl: fields.has('doubaoNeedUrl'), IcpHostOnly: fields.has('doubaoIcp'),
      AuthInfoLevel: fields.has('doubaoAuthority') ? 1 : 0,
    } }
}
