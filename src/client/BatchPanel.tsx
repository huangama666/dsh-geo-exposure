/** Search all GEO providers from one form. */
import { Button, Input } from '@deepseek-ai/dsh-client-ui-primitives'
import type { PropsLocale } from '@deepseek-ai/dsh-client-ui-slots'
import { useState, type FormEvent, type ReactNode } from 'react'
import type { GeoProject, ResultGroup, SearchError } from '../types.ts'
import { ApiError, searchAll } from './api.ts'
import { GeoIcon } from './GeoIcon.tsx'
import { ExposureResults } from './ExposureResults.tsx'

/** Render common search inputs and the completed provider comparison.
 * @param props - Active project and history refresh callback.
 * @returns All-platform search panel.
 */
export function BatchPanel({ t, project, onSearchEnd }: PropsLocale<'yuanbao-search'> & {
  project: GeoProject; onSearchEnd: () => void
}): ReactNode {
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<SearchError>()
  const [saveFailed, setSaveFailed] = useState(false)
  const [completed, setCompleted] = useState<{ groups: ResultGroup[]; query: string; brand: string; revision: number }>()
  const [keyword, setKeyword] = useState('')

  async function submit(event: FormEvent<HTMLFormElement>): Promise<void> {
    event.preventDefault()
    const query = keyword.trim()
    if (busy || !query) return
    const fields = new FormData(event.currentTarget)
    const brand = String(fields.get('brand') ?? '').trim()
    const count = Number(fields.get('count'))
    const publishedWithin = fields.get('freshness') === 'oneYear' ? 'oneYear' : ''
    setBusy(true)
    setError(undefined)
    setSaveFailed(false)
    try {
      const { result: groups, historySaveFailed } = await searchAll({ query, count, publishedWithin }, { projectId: project.id, brand })
      setSaveFailed(historySaveFailed)
      setCompleted(previous => ({ groups, query, brand, revision: (previous?.revision ?? 0) + 1 }))
    } catch (reason) {
      setError(reason instanceof ApiError ? reason.code : 'unavailable')
    } finally {
      setBusy(false)
      onSearchEnd()
    }
  }

  return <>
    <form className="yb-form yb-batch-form" onSubmit={event => { void submit(event) }}>
      <label><span>{t('query')}</span><Input name="query" required maxLength={1500} placeholder={t('queryHint')}
        value={keyword} onChange={event => { setKeyword(event.target.value) }} icon={<GeoIcon name="search" />} /></label>
      <label><span>{t('brand')}</span><Input name="brand" maxLength={200} placeholder={t('brandHint')} /></label>
      <label><span>{t('perPlatformLimit')}</span><Input name="count" type="number" min={1} max={50} defaultValue={50} required /></label>
      <label><span>{t('freshness')}</span><select name="freshness" defaultValue=""><option value="">{t('anytime')}</option>
        <option value="oneYear">{t('pastYear')}</option></select></label>
      <Button type="submit" variant="primary" disabled={busy || !keyword.trim()}>{t(busy ? 'searching' : 'batchSearch')}</Button>
    </form>
    {saveFailed && <p className="yb-error" role="alert">{t('historySaveFailed')}</p>}
    {error && <p className="yb-error" role="alert">{t(error)}</p>}
    {completed ? <div aria-busy={busy}><ExposureResults key={completed.revision} t={t} officialDomains={project.officialDomains ?? []} {...completed} /></div>
      : busy && <p className="yb-empty" role="status">{t('searching')}</p>}
  </>
}
