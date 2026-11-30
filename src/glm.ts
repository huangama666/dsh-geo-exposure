/** BigModel Web Search transport and result mapping for the GLM tab. */
import { GLM_CONTENT_SIZES, GLM_ENGINES, GLM_QUERY_LIMIT, GLM_RECENCY, GLM_SOGOU_COUNTS, glmAllowsCount, type GlmSearchInput } from './glm-options.ts'
import { createProviderAccess, failure, publicUrl, readProviderJson, record, reply, string, type ProviderKeyStore } from './provider-access.ts'
import type { SearchResponse, SearchResult } from './types.ts'

const ENDPOINT = 'https://open.bigmodel.cn/api/paas/v4/web_search'
const DOMAIN = /^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?(?:\.[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?)+$/i

/** Resolve the search fields sent to the provider.
 * @param value - Decoded search request.
 * @returns Validated provider input, or undefined when the request is invalid.
 */
export function resolveGlmInput(value: unknown): GlmSearchInput | undefined {
  const raw = record(value)
  const query = string(raw.search_query).trim()
  const engine = GLM_ENGINES.find(value => value === raw.search_engine)
  const recency = GLM_RECENCY.find(value => value === raw.search_recency_filter)
  const size = GLM_CONTENT_SIZES.find(value => value === raw.content_size)
  const intent = raw.search_intent ?? false
  const domain = string(raw.search_domain_filter).trim()
  const count = raw.count
  if (!query || Array.from(query).length > GLM_QUERY_LIMIT || !engine || typeof intent !== 'boolean') return undefined
  if (raw.search_recency_filter !== undefined && !recency) return undefined
  if (raw.content_size !== undefined && !size) return undefined
  if (raw.search_domain_filter !== undefined && (engine === 'search_pro_quark' || domain.length > 253 || !DOMAIN.test(domain))) return undefined
  if (count !== undefined && (typeof count !== 'number' || !Number.isInteger(count) || count < 1 || count > 50
    || !glmAllowsCount(engine, domain, recency) || (engine === 'search_pro_sogou' && !GLM_SOGOU_COUNTS.some(value => value === count)))) return undefined
  return {
    search_query: query, search_engine: engine, search_intent: intent,
    ...(count === undefined ? {} : { count }),
    ...(domain ? { search_domain_filter: domain } : {}),
    ...(recency ? { search_recency_filter: recency } : {}),
    ...(size ? { content_size: size } : {}),
  }
}

function resultOf(value: unknown, rank: number): SearchResult | undefined {
  const raw = record(value)
  const url = publicUrl(raw.link)
  if (!url) return undefined
  return { rank, url, title: string(raw.title), site: string(raw.media), date: string(raw.publish_date),
    passage: string(raw.content), content: '', links: [] }
}

async function searchResponse(response: Response, key: string, input: GlmSearchInput): Promise<Response> {
  const raw = record(await readProviderJson(response).catch(() => undefined))
  const id = string(raw.request_id) || response.headers.get('x-request-id') || ''
  const requestId = /^[\w-]{1,100}$/.test(id) && !id.includes(key) ? id : undefined
  const error = record(raw.error)
  const code = typeof error.code === 'number' ? String(error.code) : string(error.code)
  const status = response.status
  if (!response.ok || code) {
    if (status === 401 || status === 403) return failure('unauthorized', 502, requestId)
    if (status === 402 || code === '1113') return failure('insufficientBalance', 402, requestId)
    if (status === 400 || status === 422) return failure('invalid', 400, requestId)
    if (status === 429) return failure('rateLimited', 429, requestId)
    if (status === 408 || status === 504) return failure('timeout', 504, requestId)
    return failure('upstream', 502, requestId)
  }
  const rows = raw.search_result ?? (input.search_intent && Array.isArray(raw.search_intent) ? [] : undefined)
  if (!Array.isArray(rows)) return failure('upstream', 502, requestId)
  const results = rows.slice(0, 50).flatMap((item: unknown, index) => resultOf(item, index + 1) ?? [])
  if (rows.length && !results.length) return failure('upstream', 502, requestId)
  const output: SearchResponse = { results, ...(requestId ? { requestId } : {}) }
  return reply(output)
}

/** Create the GLM credential and search routes for one plugin activation.
 * @param fetchUpstream - Fetch transport for the official BigModel endpoint.
 * @param keys - Durable key storage.
 * @param timeoutMs - Deadline for the complete upstream request.
 * @returns Owner-only settings, search, and disposal handlers.
 */
export function createGlmRoutes(fetchUpstream: typeof fetch, keys: ProviderKeyStore, timeoutMs: number) {
  const { settings, run, dispose } = createProviderAccess(fetchUpstream, timeoutMs, keys, {
    validKey: value => value.length <= 256 && /^[a-z0-9_-]+\.[a-z0-9_-]+$/i.test(value),
  })
  return { settings, search: (request: Request) => run(request, ENDPOINT, resolveGlmInput, searchResponse), dispose }
}
