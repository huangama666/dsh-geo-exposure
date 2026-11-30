/** SearchPro transport and the plugin activation's private credential. */
import { createProviderAccess, failure, publicUrl, record, reply, score, string, type ProviderKeyStore } from './provider-access.ts'
import type { SearchError, SearchInput, SearchResponse, SearchResult } from './types.ts'

const ENDPOINT = 'https://api.wsa.cloud.tencent.com/SearchPro'
const MAX_QUERY_BYTES = 1500
/** Result counts accepted by SearchPro. */
export const YUANBAO_COUNTS = [10, 20, 30, 40, 50] as const satisfies readonly SearchInput['Cnt'][]
const HOST_NAME = /^[a-z0-9](?:[a-z0-9-]*[a-z0-9])?(?:\.[a-z0-9](?:[a-z0-9-]*[a-z0-9])?)+$/i
const DATE = '\\d{4}-\\d{2}-\\d{2}'
const FRESHNESS = new RegExp(`^(?:d(?:[1-9]|[12]\\d|30)|m(?:[1-9]|1[0-2])|y[1-5]|${DATE}(?:,${DATE})?)$`)
const PROVIDER_ERRORS: ReadonlyMap<string, SearchError> = new Map([
  ['InvalidParameter', 'invalid'], ['UnauthorizedOperation', 'unauthorized'], ['ResourceNotFound', 'notOpened'],
  ['ResourceUnavailable', 'serviceUnavailable'], ['RequestLimitExceeded', 'rateLimited'],
])

function resultOf(value: unknown, rank: number): SearchResult | undefined {
  if (typeof value !== 'string') return undefined
  let raw: Record<string, unknown>
  try { raw = record(JSON.parse(value)) } catch (_error) { return undefined }
  const url = publicUrl(raw.url)
  const title = string(raw.title)
  if (!title && !url) return undefined
  const relevance = score(raw.score, 1)
  const authority = score(raw.authority_level, 5)
  const links = Array.isArray(raw.deeplinks) ? raw.deeplinks.flatMap((entry: unknown) => {
    const link = record(entry)
    const href = publicUrl(link.url)
    return href ? [{ title: string(link.title) || href, url: href }] : []
  }) : []
  return { rank, title, url, site: string(raw.site), date: string(raw.date), passage: string(raw.passage),
    content: string(raw.content), ...(relevance === undefined ? {} : { score: relevance }),
    ...(authority === undefined ? {} : { authority }), links }
}

function validSite(site: string): boolean {
  if (!site.startsWith('exclude:')) return HOST_NAME.test(site)
  const domains = site.slice('exclude:'.length).split('|')
  return domains.length <= 5 && domains.every(domain => HOST_NAME.test(domain))
}

/** Resolve the search fields sent to the provider.
 * @param value - Decoded search request.
 * @returns Validated provider input, or undefined when the request is invalid.
 */
export function resolveYuanbaoInput(value: unknown): SearchInput | undefined {
  const { Query, Mode, Cnt, Freshness, Site, Industry, Deeplinks } = record(value)
  const query = string(Query).trim()
  if (!query || Buffer.byteLength(query) > MAX_QUERY_BYTES) return undefined
  if (Mode !== 0 && Mode !== 1 && Mode !== 2) return undefined
  const count = YUANBAO_COUNTS.find(size => size === Cnt)
  if (count === undefined) return undefined
  if (Freshness !== undefined && (typeof Freshness !== 'string' || !FRESHNESS.test(Freshness))) return undefined
  if (Site !== undefined && (typeof Site !== 'string' || Site.length > 1280 || !validSite(Site))) return undefined
  if (Industry !== undefined && Industry !== 'gov' && Industry !== 'news' && Industry !== 'acad' && Industry !== 'finance') return undefined
  if (Deeplinks !== undefined && typeof Deeplinks !== 'boolean') return undefined
  return { Query: query, Mode, Cnt: count, ...(Freshness ? { Freshness } : {}), ...(Site ? { Site } : {}),
    ...(Industry ? { Industry } : {}), ...(Deeplinks === true ? { Deeplinks } : {}) }
}

async function searchResponse(response: Response, authorization: string, input: SearchInput): Promise<Response> {
  const raw = record(record(await response.json()).Response)
  const upstreamId = string(raw.RequestId)
  const requestId = /^[\w-]{1,100}$/.test(upstreamId) && !upstreamId.includes(authorization) ? upstreamId : undefined
  const code = string(record(raw.Error).Code)
  const version = raw.Version === 'standard' || raw.Version === 'flagship' || raw.Version === 'lite' ? raw.Version : undefined
  if (code || !response.ok) {
    const error = PROVIDER_ERRORS.get(code) ?? (response.status === 401 || response.status === 403 ? 'unauthorized' : 'upstream')
    return failure(error, error === 'rateLimited' ? 429 : error === 'invalid' ? 400 : 502, requestId)
  }
  // SearchPro can omit Pages on successful queries with no matches.
  const pages = raw.Pages === undefined && raw.Query === input.Query && version && requestId ? [] : raw.Pages
  if (!Array.isArray(pages)) return failure('upstream', 502, requestId)
  const results = pages.flatMap((page: unknown, index: number) => resultOf(page, index + 1) ?? [])
  if (pages.length && !results.length) return failure('upstream', 502, requestId)
  const output: SearchResponse = { results, ...(requestId ? { requestId } : {}),
    ...(version ? { version } : {}) }
  return reply(output)
}

/** Create SearchPro handlers for one plugin activation.
 * @param fetchUpstream - Fetch implementation used for the fixed Tencent endpoint.
 * @param keys - Durable key storage.
 * @param timeoutMs - Deadline for reading the complete upstream response.
 * @returns Route handlers and a disposer that aborts pending searches.
 */
export function createSearchRoutes(fetchUpstream: typeof fetch, keys: ProviderKeyStore, timeoutMs = 15000) {
  const { settings, run, dispose } = createProviderAccess(fetchUpstream, timeoutMs, keys)
  return { settings, search: (request: Request) => run(request, ENDPOINT, resolveYuanbaoInput, searchResponse), dispose }
}
