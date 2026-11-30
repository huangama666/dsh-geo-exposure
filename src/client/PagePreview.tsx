/** On-demand DeepSeek Markdown inspection for one search result. */
import { Button } from '@deepseek-ai/dsh-client-ui-primitives'
import type { PropsLocale } from '@deepseek-ai/dsh-client-ui-slots'
import { useEffect, useRef, useState, type ReactNode } from 'react'
import type { PageContent } from '../types.ts'
import { ApiError, fetchPage } from './api.ts'
import { searchErrorLabel } from './locales.ts'

/** Render a per-result fetch action, reusing its response while the result remains mounted.
 * @param props - Result URL and localized copy.
 * @returns A fetch action and text preview.
 */
export function PagePreview({ t, url }: PropsLocale<'yuanbao-search'> & { url: string }): ReactNode {
  const [page, setPage] = useState<PageContent>()
  const [expanded, setExpanded] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<ApiError>()
  const active = useRef<AbortController>()
  useEffect(() => () => active.current?.abort(), [])

  async function open(): Promise<void> {
    if (busy) return
    if (page) { setExpanded(!expanded); return }
    const controller = new AbortController()
    active.current = controller
    setBusy(true)
    setError(undefined)
    try {
      const content = await fetchPage(url, controller.signal)
      if (controller.signal.aborted) return
      setPage(content)
      setExpanded(true)
    } catch (reason) {
      if (!controller.signal.aborted) setError(reason instanceof ApiError ? reason : new ApiError('unavailable'))
    } finally {
      if (!controller.signal.aborted) setBusy(false)
    }
  }

  return <div className="yb-page-preview">
    <Button size="sm" variant="outline" disabled={busy} aria-expanded={expanded} onClick={() => { void open() }}>
      {t(busy ? 'fetchingPage' : expanded ? 'hidePage' : page ? 'showPage' : 'fetchPage')}
    </Button>
    {error && <p className="yb-error" role="alert">{t(searchErrorLabel('deepseek', error.code))}</p>}
    {expanded && page && <div className="yb-page-content">
      {page.title && <h4>{page.title}</h4>}
      <pre tabIndex={0} aria-label={t('pageMarkdown')}>{page.content}</pre>
    </div>}
  </div>
}
