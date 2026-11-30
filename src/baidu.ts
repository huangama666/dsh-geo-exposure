/** Qianfan's Baidu search transport and reference mapping. */
import { BAIDU_EDITIONS, BAIDU_IMAGE_FILTERS, BAIDU_QUERY_LIMIT, BAIDU_RECENCY, BAIDU_REGIONS, BAIDU_RESOURCE_LIMITS, baiduQueryLength } from './baidu-options.ts'
import { validDoubaoDomains, validDoubaoTimeRange } from './doubao-options.ts'
import { createProviderAccess, failure, publicUrl, readProviderJson, record, reply, score, string, type ProviderKeyStore } from './provider-access.ts'
import type { SearchResponse, SearchResult } from './types.ts'

const ENDPOINT = 'https://qianfan.baidubce.com/v2/ai_search/web_search'

function validSites(value: unknown): value is string[] | undefined {
  return value === undefined || (Array.isArray(value) && value.length <= 100
    && value.every(site => typeof site === 'string' && !site.includes('|') && validDoubaoDomains(site, 1)))
}

function imageFilter(value: unknown) {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return undefined
  const image = record(value)
  const size = BAIDU_IMAGE_FILTERS.size.find(item => item === image.size)
  const ratio = BAIDU_IMAGE_FILTERS.ratio.find(item => item === image.ratio)
  const format = BAIDU_IMAGE_FILTERS.format.find(item => item === image.format)
  const simi_threshold = score(image.simi_threshold, 1)
  if ((image.size !== undefined && size === undefined) || (image.ratio !== undefined && ratio === undefined)
    || (image.format !== undefined && format === undefined)
    || (image.simi_threshold !== undefined && simi_threshold === undefined)) return undefined
  return { size, ratio, format, simi_threshold }
}

/** Resolve the search fields sent to the provider.
 * @param value - Decoded search request.
 * @returns Validated provider input, or undefined when the request is invalid.
 */
export function resolveBaiduInput(value: unknown) {
  const raw = record(value)
  const query = string(raw.query).trim()
  const edition = BAIDU_EDITIONS.find(item => item === raw.edition)
  if (!edition || !query || baiduQueryLength(query) > BAIDU_QUERY_LIMIT) return undefined
  const counts = record(raw.counts)
  const resource_type_filter = []
  for (const [type, limit] of Object.entries(BAIDU_RESOURCE_LIMITS)) {
    const top_k = counts[type]
    if (top_k === undefined || top_k === 0) continue
    if (typeof top_k !== 'number' || !Number.isInteger(top_k) || top_k < 1 || top_k > limit) return undefined
    if (edition !== 'standard' && type !== 'web') return undefined
    resource_type_filter.push({ type, top_k })
  }
  if (!resource_type_filter.length) return undefined
  if (!validSites(raw.sites) || !validSites(raw.blocked)) return undefined
  const recency = BAIDU_RECENCY.find(item => item === raw.recency)
  const region = BAIDU_REGIONS.find(item => item === raw.region)
  if ((raw.recency !== undefined && !recency) || (raw.region !== undefined && (!region || edition !== 'turbo'))) return undefined
  const { start, end } = record(raw.dates)
  if (raw.dates !== undefined && (recency || typeof start !== 'string' || typeof end !== 'string'
    || !validDoubaoTimeRange(`${start}..${end}`))) return undefined
  const image = raw.image === undefined ? undefined : imageFilter(raw.image)
  if (raw.image !== undefined && (!image || edition !== 'standard' || !counts.image)) return undefined
  const { safe, rewrite, deep, chunks } = raw
  if ([safe, rewrite, deep].some(flag => flag !== undefined && typeof flag !== 'boolean')) return undefined
  if (deep && edition !== 'pro') return undefined
  if (chunks !== undefined && (edition === 'standard' || ![1, 2, 3].some(count => count === chunks))) return undefined
  const city = string(raw.city).trim()
  const configId = string(raw.configId).trim()
  if (raw.city !== undefined && (!city || city.length > 100)) return undefined
  if (raw.configId !== undefined && (!configId || configId.length > 256)) return undefined
  return {
    messages: [{ role: 'user', content: query }], search_source: 'baidu_search_v2', edition, resource_type_filter,
    ...(region ? { compliance_scene: region } : {}), ...(recency ? { search_recency_filter: recency } : {}),
    ...(raw.blocked?.length ? { block_websites: raw.blocked } : {}), ...(city ? { geo: { city: [city] } } : {}),
    ...(configId ? { config_id: configId } : {}), ...(chunks === undefined ? {} : { chunks_per_doc: chunks }),
    ...(safe === undefined ? {} : { safe_search: safe }),
    ...(rewrite !== undefined || deep ? { query_policy: { enable_rewrite: rewrite, ...(deep ? { query_plan_type: 'deep' } : {}) } } : {}),
    ...(raw.sites?.length || image || raw.dates !== undefined ? { search_filter: {
      ...(raw.sites?.length || image ? { match: { site: raw.sites, image } } : {}),
      ...(raw.dates !== undefined ? { range: { page_time: { gte: start, lte: end } } } : {}),
    } } : {}),
  }
}

function dimension(value: unknown): number | undefined {
  const size = typeof value === 'number' || typeof value === 'string' ? Number(value) : 0
  return Number.isSafeInteger(size) && size > 0 ? size : undefined
}

function resultOf(value: unknown, rank: number): SearchResult | undefined {
  const raw = record(value)
  const title = string(raw.title) || string(raw.web_anchor)
  const url = publicUrl(raw.url)
  const picture = record(raw.image)
  const video = record(raw.video)
  const imageUrl = publicUrl(picture.url) || publicUrl(video.hover_pic)
  const videoUrl = publicUrl(video.url)
  const passage = string(raw.snippet)
  const content = string(raw.content) || string(raw.aladdin)
  if (!title && !url && !imageUrl && !videoUrl && !passage && !content) return undefined
  const width = dimension(picture.width)
  const height = dimension(picture.height)
  const relevance = score(raw.rerank_score, 1)
  const authorityScore = score(raw.authority_score, 1)
  const resourceType = raw.is_aladdin === true ? 'aladdin' : raw.type === 'image' || raw.type === 'video' ? raw.type : 'web'
  return { rank, title, url, site: string(raw.website), date: string(raw.date), passage, content: content === passage ? '' : content,
    links: [], resourceType, ...(relevance === undefined ? {} : { score: relevance }),
    ...(authorityScore === undefined ? {} : { authorityScore }), ...(videoUrl ? { videoUrl } : {}),
    ...(imageUrl ? { image: { url: imageUrl, ...(width ? { width } : {}), ...(height ? { height } : {}) } } : {}) }
}

async function searchResponse(response: Response, key: string): Promise<Response> {
  const raw = record(await readProviderJson(response).catch(() => undefined))
  const id = string(raw.request_id) || string(raw.requestId) || response.headers.get('x-request-id') || ''
  const requestId = /^[\w-]{1,100}$/.test(id) && !id.includes(key) ? id : undefined
  const code = typeof raw.code === 'number' ? String(raw.code) : string(raw.code)
  const { status } = response
  if (!response.ok || (code && code !== '0')) {
    if (status === 401 || code === '216003') return failure('unauthorized', 502, requestId)
    if (status === 403) return failure('notOpened', 502, requestId)
    if (status === 402 || code === 'QUOTA_USER_DAILY_FREE' || code === 'BILLING_INSUFFICIENT_BALANCE') return failure('insufficientBalance', 402, requestId)
    if (status === 429 || code === 'RATE_LIMIT_SEARCH_QPS') return failure('rateLimited', 429, requestId)
    if (status === 400 || status === 422 || code === 'InvalidArgument') return failure('invalid', 400, requestId)
    if (status === 408 || status === 504) return failure('timeout', 504, requestId)
    return failure('upstream', 502, requestId)
  }
  if (!Array.isArray(raw.references)) return failure('upstream', 502, requestId)
  const results = raw.references.slice(0, 95).flatMap((row: unknown, index) => resultOf(row, index + 1) ?? [])
  if (raw.references.length && !results.length) return failure('upstream', 502, requestId)
  const output: SearchResponse = { results, ...(requestId ? { requestId } : {}) }
  return reply(output)
}

/** Create the Baidu search and key routes for one activation.
 * @param fetchUpstream - Transport to Qianfan's official search endpoint.
 * @param keys - Durable key storage.
 * @param timeoutMs - Deadline covering upstream headers and body.
 * @returns Authenticated handlers and the activation disposer.
 */
export function createBaiduRoutes(fetchUpstream: typeof fetch, keys: ProviderKeyStore, timeoutMs: number) {
  const { settings, run, dispose } = createProviderAccess(fetchUpstream, timeoutMs, keys, {
    validKey: value => value.length <= 256 && /^bce-v3\/[\w-]+\/[a-z0-9]+$/i.test(value),
  })
  return { settings, search: (request: Request) => run(request, ENDPOINT, resolveBaiduInput, searchResponse), dispose }
}
