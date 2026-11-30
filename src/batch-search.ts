/** Run one query through each configured search engine and retain each engine's own response. */
import type { BaiduSearchInput } from './baidu-options.ts'
import type { DoubaoSearchInput } from './doubao-options.ts'
import type { GlmSearchInput } from './glm-options.ts'
import { KIMI_MAX_COUNT } from './kimi.ts'
import { failure, readJsonBody, readProviderJson, record, reply, string } from './provider-access.ts'
import { YUANBAO_COUNTS } from './search.ts'
import { PROVIDERS, type CredentialProvider, type DeepSeekSearchInput, type KimiSearchInput, type SearchInput } from './types.ts'

type SearchHandler = (request: Request) => Promise<Response>
type PublicationWindow = { start: string; end: string }
type BatchInput = { query: string; count: number; publishedWithin: '' | 'oneYear'; dates?: PublicationWindow }

const MAX_COUNT = 50
const calendar = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Shanghai', year: 'numeric', month: '2-digit', day: '2-digit' })

function publicationWindow(): PublicationWindow {
  const end = calendar.format(new Date())
  const start = new Date(`${end}T00:00:00Z`)
  const month = start.getUTCMonth()
  start.setUTCFullYear(start.getUTCFullYear() - 1)
  if (start.getUTCMonth() !== month) start.setUTCDate(0)
  return { start: start.toISOString().slice(0, 10), end }
}

/** Resolve the filters and dates for a batch of searches.
 * @param value - Decoded workbench request.
 * @returns Validated search parameters or undefined if invalid.
 */
export function resolveBatchInput(value: unknown): BatchInput | undefined {
  const raw = record(value)
  const query = string(raw.query).trim()
  const count = raw.count === undefined ? MAX_COUNT : raw.count
  const publication = raw.publishedWithin
  if (!query || typeof count !== 'number' || !Number.isInteger(count) || count < 1 || count > MAX_COUNT) return undefined
  if (publication !== undefined && publication !== '' && publication !== 'oneYear') return undefined
  return { query, count, publishedWithin: publication ?? '', ...(publication === 'oneYear' ? { dates: publicationWindow() } : {}) }
}

function providerInputs({ query, count, dates }: BatchInput) {
  const recency = dates ? { search_recency_filter: 'oneYear' } as const : {}
  const deepseek: DeepSeekSearchInput = { query: dates ? `${query} after:${dates.start}` : query, count }
  const yuanbao: SearchInput = { Query: query, Mode: 0, Cnt: YUANBAO_COUNTS.find(size => size >= count) ?? MAX_COUNT,
    ...(dates ? { Freshness: `${dates.start},${dates.end}` } : {}) }
  const glm: GlmSearchInput = { search_query: query, search_engine: 'search_std', search_intent: false, count, ...recency }
  const doubao: DoubaoSearchInput = { Query: query, SearchType: 'web', Count: count,
    ...(dates ? { TimeRange: `${dates.start}..${dates.end}` } : {}) }
  const kimi: KimiSearchInput = { text_query: query, limit: Math.min(count, KIMI_MAX_COUNT) }
  const quark: GlmSearchInput = { search_query: query, search_engine: 'search_pro_quark', search_intent: false, ...recency }
  const baidu: BaiduSearchInput = { query, edition: 'standard', counts: { web: count }, ...(dates ? { dates } : {}) }
  return { deepseek, yuanbao, glm, doubao, kimi, quark, baidu }
}

function hasPublicationInWindow(value: unknown, dates: PublicationWindow): boolean {
  const match = /^(\d{4})[-/](\d{2})[-/](\d{2})(?:$|[T ])/.exec(string(record(value).date))
  if (!match) return false
  const day = `${match[1]}-${match[2]}-${match[3]}`
  const date = new Date(`${day}T00:00:00Z`)
  return day >= dates.start && day <= dates.end && Number.isFinite(date.getTime()) && date.toISOString().startsWith(day)
}

/** Build an authenticated batch handler from the activation's existing search handlers.
 * @param handlers - Search routes sharing the plugin's saved keys and request deadlines.
 * @returns A POST handler returning seven entries in a fixed order with an independent results array in each.
 */
export function createBatchSearch(handlers: Readonly<Record<CredentialProvider, SearchHandler>>): (request: Request, resolved?: BatchInput) => Promise<Response> {
  return async (request, resolved) => {
    const input = resolved ?? resolveBatchInput(await readJsonBody(request))
    if (!input) return failure('invalid', 400)
    const cancelled = () => request.signal.aborted
    if (cancelled()) return failure('cancelled', 503)
    const { count, dates } = input
    const payloads = providerInputs(input)
    const output = await Promise.all(PROVIDERS.map(async (provider) => {
      const handler = handlers[provider === 'quark' ? 'glm' : provider]
      try {
        const response = await handler(new Request(request.url, {
          method: 'POST', headers: { 'content-type': 'application/json' },
          body: JSON.stringify(payloads[provider]), signal: request.signal,
        }))
        const body = record(await readProviderJson(response))
        const requestId = string(body.requestId)
        const metadata = requestId ? { requestId } : {}
        if (!response.ok) {
          return { provider, results: [], error: string(body.error) || 'upstream', status: response.status, ...metadata }
        }
        if (!Array.isArray(body.results)) return { provider, results: [], error: 'upstream', status: 502, ...metadata }
        const rows: unknown[] = body.results
        // Kimi Basic exposes dates on results but has no publication filter in its request.
        const results = provider === 'kimi' && dates ? rows.filter(row => hasPublicationInWindow(row, dates)) : rows
        return { provider, results: results.slice(0, count), ...metadata }
      } catch (_error) {
        return { provider, results: [], error: 'upstream', status: 502 }
      }
    }))
    return cancelled() ? reply({ error: 'cancelled', groups: output }, 503) : reply(output)
  }
}
