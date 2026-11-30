/** DeepSeek's direct Search and Fetch endpoints for the exposure workbench. */
import { createProviderAccess, failure, publicUrl, readProviderJson, record, reply, score, string, type ProviderKeyStore } from './provider-access.ts'
import type { DeepSeekSearchInput, PageContent, SearchResponse, SearchResult } from './types.ts'

const BASE = 'https://api.deepseek.com/v1/tools'

/** Resolve the search fields sent to the provider.
 * @param value - Decoded search request.
 * @returns Validated provider input, or undefined when the request is invalid.
 */
export function resolveDeepSeekInput(value: unknown): DeepSeekSearchInput | undefined {
  const input = record(value)
  const query = string(input.query).trim()
  const count = input.count ?? 10
  const question = input.ori_question == null ? undefined : string(input.ori_question).trim()
  if (!query || [...query].length > 128 || typeof count !== 'number' || !Number.isInteger(count) || count < 1 || count > 50) return undefined
  if (question !== undefined && (!question || [...question].length > 128)) return undefined
  return { query, count, ...(question === undefined ? {} : { ori_question: question }) }
}

function pageInput(value: unknown): { url: string } | undefined {
  const input = string(record(value).url)
  if (input.length > 8192) return undefined
  const url = publicUrl(input)
  return url && url.length <= 8192 ? { url } : undefined
}

async function requestFailure(response: Response, isFetch: boolean): Promise<Response> {
  await response.body?.cancel()
  switch (response.status) {
    case 400:
    case 413: return failure('invalid', 400)
    case 401: return failure('unauthorized', 502)
    case 402: return failure('insufficientBalance', 402)
    case 403:
    case 404: return failure(isFetch ? 'pageUnavailable' : 'upstream', 502)
    case 408:
    case 504: return failure('timeout', 504)
    case 429: return failure('rateLimited', 429)
    default: return failure('upstream', 502)
  }
}

function resultOf(value: unknown, rank: number): SearchResult | undefined {
  const raw = record(value)
  const url = publicUrl(raw.url)
  if (!url) return undefined
  const rerank = score(raw.rerank_score, 3)
  const authority = score(raw.authority, 4)
  return { rank, title: string(raw.title), url, site: string(raw.site_name), date: string(raw.date),
    passage: string(raw.snippet), content: string(raw.summary), links: [],
    ...(rerank === undefined ? {} : { score: rerank }),
    ...(authority === undefined || !Number.isInteger(authority) ? {} : { authority }),
  }
}

async function searchResponse(response: Response): Promise<Response> {
  if (!response.ok) return requestFailure(response, false)
  const { results } = record(await readProviderJson(response))
  if (!Array.isArray(results)) return failure('upstream', 502)
  const output: SearchResponse = { results: results.slice(0, 50).flatMap((item: unknown, index) => resultOf(item, index + 1) ?? []) }
  return results.length && !output.results.length ? failure('upstream', 502) : reply(output)
}

async function pageResponse(response: Response): Promise<Response> {
  if (!response.ok) return requestFailure(response, true)
  const raw = record(await readProviderJson(response))
  if (typeof raw.content !== 'string') return failure('upstream', 502)
  if (!raw.content.trim()) return failure('pageUnavailable', 502)
  const output: PageContent = { title: string(raw.title), content: raw.content }
  return reply(output)
}

/** Create handlers for a plugin-local DeepSeek credential and its two capabilities.
 * @param fetchUpstream - Fetch transport for official DeepSeek endpoints.
 * @param keys - Durable key storage.
 * @param timeoutMs - Deadline for each upstream request.
 * @param resolveToken - Optional Harness login resolver for the exact DeepSeek endpoint.
 * @returns Owner-only settings, search, page fetch, and disposal handlers.
 */
export function createDeepSeekRoutes(fetchUpstream: typeof fetch, keys: ProviderKeyStore, timeoutMs: number,
  resolveToken?: (endpoint: string) => Promise<string | undefined>) {
  const { settings, run, dispose } = createProviderAccess(fetchUpstream, timeoutMs, keys,
    resolveToken ? { account: { searchEndpoint: `${BASE}/search`, resolveToken } } : undefined)
  return {
    settings, dispose,
    search: (request: Request) => run(request, `${BASE}/search`, resolveDeepSeekInput, searchResponse),
    page: (request: Request) => run(request, `${BASE}/fetch`, pageInput, pageResponse),
  }
}
