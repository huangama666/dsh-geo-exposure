/** Moonshot's standalone Kimi Basic search transport and result mapping. */
import { createProviderAccess, failure, publicUrl, readProviderJson, record, reply, string, type ProviderKeyStore } from './provider-access.ts'
import type { KimiSearchInput, SearchResponse, SearchResult } from './types.ts'

const ENDPOINT = 'https://api.moonshot.cn/v1/tools/search'
/** Maximum result count accepted by Kimi Basic. */
export const KIMI_MAX_COUNT = 20

/** Resolve the search fields sent to the provider.
 * @param value - Decoded search request.
 * @returns Validated provider input, or undefined when the request is invalid.
 */
export function resolveKimiInput(value: unknown): KimiSearchInput | undefined {
  const raw = record(value)
  const text_query = string(raw.text_query).trim()
  const { limit, include_content } = raw
  if (!text_query) return undefined
  if (limit !== undefined && (typeof limit !== 'number' || !Number.isInteger(limit) || limit < 1 || limit > KIMI_MAX_COUNT)) return undefined
  if (include_content !== undefined && typeof include_content !== 'boolean') return undefined
  return { text_query, ...(limit === undefined ? {} : { limit }), ...(include_content === undefined ? {} : { include_content }) }
}

function resultOf(value: unknown, rank: number): SearchResult | undefined {
  const raw = record(value)
  const url = publicUrl(raw.url)
  if (!url) return undefined
  const authorityLabel = string(raw.authority)
  return { rank, url, title: string(raw.title), site: string(raw.site_name), date: string(raw.date),
    passage: string(raw.snippet), content: string(raw.text), links: [], ...(authorityLabel ? { authorityLabel } : {}) }
}

async function searchResponse(response: Response, key: string): Promise<Response> {
  const id = response.headers.get('x-msh-track-id') ?? ''
  const requestId = /^[\w-]{1,100}$/.test(id) && !id.includes(key) ? id : undefined
  const raw = record(await readProviderJson(response).catch(() => undefined))
  if (!response.ok) {
    const { status } = response
    if (status === 401) return failure('unauthorized', 502, requestId)
    if (status === 403) return failure('notOpened', 502, requestId)
    if (status === 402) return failure('insufficientBalance', 402, requestId)
    if (status === 400 || status === 422) return failure('invalid', 400, requestId)
    if (status === 429) return failure('rateLimited', 429, requestId)
    if (status === 408 || status === 504) return failure('timeout', 504, requestId)
    return failure('upstream', 502, requestId)
  }
  const rows = raw.search_results
  if (!Array.isArray(rows)) return failure('upstream', 502, requestId)
  const results = rows.slice(0, KIMI_MAX_COUNT).flatMap((row: unknown, index) => resultOf(row, index + 1) ?? [])
  if (rows.length && !results.length) return failure('upstream', 502, requestId)
  const output: SearchResponse = { results, ...(requestId ? { requestId } : {}) }
  return reply(output)
}

/** Create the Kimi Basic routes and saved API key.
 * @param fetchUpstream - Fetch transport for the official Moonshot endpoint.
 * @param keys - Durable key storage.
 * @param timeoutMs - Deadline covering upstream headers and body.
 * @returns Owner-only settings and search handlers plus activation disposal.
 */
export function createKimiRoutes(fetchUpstream: typeof fetch, keys: ProviderKeyStore, timeoutMs: number) {
  const { settings, run, dispose } = createProviderAccess(fetchUpstream, timeoutMs, keys)
  return { settings, search: (request: Request) => run(request, ENDPOINT, resolveKimiInput, searchResponse), dispose }
}
