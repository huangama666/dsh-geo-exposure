/** Convert the DeepSeek form's optional filters to Search API query operators. */

function words(input: string): string[] {
  return input.split(/[\s,，、]+/u).filter(Boolean)
}

function operators(values: string[], valid: (value: string) => boolean, format: (value: string) => string, separator = ' '): string | undefined {
  return values.every(valid) ? values.map(format).join(separator) : undefined
}

function isDomain(value: string): boolean {
  return /^[\p{L}\p{M}\p{N}-]+(?:\.[\p{L}\p{M}\p{N}-]+)+$/u.test(value)
    && value.split('.').every(label => !label.startsWith('-') && !label.endsWith('-'))
}

function phrases(input: string, prefix: string): string | undefined {
  return operators(input.split(/\r?\n/).map(line => line.trim()).filter(Boolean), phrase => !phrase.includes('"'), phrase => `${prefix}"${phrase}"`)
}

function dateOperator(input: string, prefix: string): string | undefined {
  const date = input.trim()
  if (!date) return ''
  if (!/^\d{4}(?:-\d{2}-\d{2})?$/.test(date) || date.startsWith('0000')) return undefined
  if (date.length > 4) {
    const timestamp = new Date(`${date}T00:00:00Z`)
    if (!Number.isFinite(timestamp.getTime()) || timestamp.toISOString().slice(0, 10) !== date) return undefined
  }
  return prefix + date
}

const formatters = {
  includeSites: (input: string) => operators(words(input), isDomain, site => `site:${site}`, ' OR '),
  excludeSites: (input: string) => operators(words(input), isDomain, site => `-site:${site}`),
  excludeWords: (input: string) => operators(words(input), word => !word.startsWith('-') && !/[":]/.test(word), word => `-${word}`),
  languages: (input: string) => {
    const languages = words(input)
    if (!languages.length) return ''
    if (!languages.every(language => /^[a-z]{2,8}(?:-[a-z0-9]{1,8})*$/i.test(language))) return undefined
    return `lang:${languages.join(',')}`
  },
  excludePhrases: (input: string) => phrases(input, '-'),
  exactPhrases: (input: string) => phrases(input, ''),
  after: (input: string) => dateOperator(input, 'after:'),
  before: (input: string) => dateOperator(input, 'before:'),
}

/** Search filters represented as editable form text. */
export type DeepSeekFilter = keyof typeof formatters

/** Raw text for the filters the user has edited. */
export type DeepSeekFilters = Partial<Record<DeepSeekFilter, string>>

/** The composed request query or the first filter with invalid input. */
export type DeepSeekQuery = { query: string; invalidField?: never } | { query?: never; invalidField: DeepSeekFilter }

/** Append formatted operators while preserving any syntax in the keyword field.
 * @param keywords - The main search field, including any manually entered operators.
 * @param filters - Optional filters entered in the form.
 * @returns The query to preview and submit, or the field that needs correction.
 */
export function buildDeepSeekQuery(keywords: string, filters: DeepSeekFilters): DeepSeekQuery {
  const parts = [keywords.trim()]
  for (const field of Object.keys(formatters) as DeepSeekFilter[]) {
    const operator = formatters[field](filters[field] ?? '')
    if (operator === undefined) return { invalidField: field }
    if (operator) parts.push(operator)
  }
  return { query: parts.filter(Boolean).join(' ') }
}
