/** Search operator fields and the exact query assembled from them. */
import { Input } from '@deepseek-ai/dsh-client-ui-primitives'
import type { PropsLocale } from '@deepseek-ai/dsh-client-ui-slots'
import { useId, type ReactNode } from 'react'
import type { DeepSeekFilter, DeepSeekFilters as FilterValues, DeepSeekQuery } from './deepseek-query.ts'
import type { CopyKey } from './locales.ts'

const fields: readonly { name: DeepSeekFilter; hint: CopyKey; error: CopyKey; multiline?: boolean }[] = [
  { name: 'includeSites', hint: 'domainsHint', error: 'domainsError' },
  { name: 'excludeSites', hint: 'domainsHint', error: 'domainsError' },
  { name: 'excludeWords', hint: 'wordsHint', error: 'wordsError' },
  { name: 'languages', hint: 'languagesHint', error: 'languagesError' },
  { name: 'excludePhrases', hint: 'phrasesHint', error: 'phrasesError', multiline: true },
  { name: 'exactPhrases', hint: 'phrasesHint', error: 'phrasesError', multiline: true },
  { name: 'after', hint: 'dateHint', error: 'dateError' },
  { name: 'before', hint: 'dateHint', error: 'dateError' },
]

type Props = PropsLocale<'yuanbao-search'> & {
  values: FilterValues
  change: (name: DeepSeekFilter, value: string) => void
  composed: DeepSeekQuery
  limit: number
  length: number
}

/** Render optional search filters, validation and the composed query.
 * @param props - Draft values, update callback and composition result.
 * @returns The search filters within the owning search form.
 */
export function DeepSeekFilters({ t, values, change, composed, limit, length }: Props): ReactNode {
  const id = useId()
  return <details className="yb-syntax">
    <summary>{t('searchFilters')}</summary>
    <div className="yb-syntax-grid">
      {fields.map(({ name, hint, error, multiline }) => {
        const invalid = composed.invalidField === name
        const errorId = `${id}-${name}`
        const props = {
          name, value: values[name] ?? '', placeholder: t(hint), maxLength: limit * 2,
          'aria-invalid': invalid || undefined, 'aria-describedby': invalid ? errorId : undefined,
        }
        return <div key={name}>
          <label><span>{t(name)}</span>
            {multiline
              ? <textarea {...props} rows={2} onChange={(event) => { change(name, event.target.value) }} />
              : <Input {...props} onChange={(event) => { change(name, event.target.value) }} />}
          </label>
          {invalid && <p id={errorId} className="yb-error">{t(error)}</p>}
        </div>
      })}
    </div>
    <div className="yb-query-preview">
      <div className="yb-preview-heading">
        <span>{t('queryPreview')}</span>
        <a className="yb-link yb-muted" href="https://api-docs.deepseek.com/zh-cn/guides/search/#搜索语法" target="_blank" rel="noreferrer">{t('syntaxDocs')}</a>
      </div>
      <code>{composed.query || '—'}</code>
      {composed.query !== undefined && <span className={length > limit ? 'yb-error' : 'yb-muted'}>{length} / {limit}</span>}
      {length > limit && <p className="yb-error" role="status">{t('queryTooLong')}</p>}
    </div>
  </details>
}
