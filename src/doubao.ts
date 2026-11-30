/** Volcengine Doubao Custom transport and result mapping. */
import {
  DOUBAO_COUNT_LIMITS, DOUBAO_DOMAIN_LIMITS, DOUBAO_IMAGE_SHAPES, DOUBAO_INDUSTRIES, DOUBAO_QUERY_LIMIT,
  validDoubaoDomains, validDoubaoTimeRange, type DoubaoImageFilters, type DoubaoSearchInput, type DoubaoWebFilters,
} from './doubao-options.ts'
import { createProviderAccess, failure, publicUrl, readProviderJson, record, reply, score, string, type ProviderKeyStore } from './provider-access.ts'
import type { SearchResponse, SearchResult } from './types.ts'

const ENDPOINT = 'https://open.feedcoopapi.com/search_api/web_search'

function optionalObject(value: unknown): Record<string, unknown> | undefined {
  if (value === undefined) return {}
  if (typeof value === 'object' && value !== null && !Array.isArray(value)) return record(value)
  return undefined
}

function webFilters(raw: Record<string, unknown>): DoubaoWebFilters | undefined {
  const filters: DoubaoWebFilters = {}
  for (const field of ['NeedContent', 'NeedUrl', 'IcpHostOnly'] as const) {
    const value = raw[field]
    if (value === undefined) continue
    if (typeof value !== 'boolean') return undefined
    filters[field] = value
  }
  for (const field of ['Sites', 'BlockHosts'] as const) {
    const value = raw[field]
    if (value === undefined) continue
    if (typeof value !== 'string' || !validDoubaoDomains(value, DOUBAO_DOMAIN_LIMITS[field])) return undefined
    filters[field] = value
  }
  if (raw.AuthInfoLevel !== undefined) {
    if (raw.AuthInfoLevel !== 0 && raw.AuthInfoLevel !== 1) return undefined
    filters.AuthInfoLevel = raw.AuthInfoLevel
  }
  return filters
}

function positiveInteger(value: unknown): value is number {
  return typeof value === 'number' && Number.isSafeInteger(value) && value > 0
}

function imageFilters(raw: Record<string, unknown>): DoubaoImageFilters | undefined {
  const filters: DoubaoImageFilters = {}
  for (const field of ['ImageWidthMin', 'ImageWidthMax', 'ImageHeightMin', 'ImageHeightMax'] as const) {
    const value = raw[field]
    if (value === undefined) continue
    if (!positiveInteger(value)) return undefined
    filters[field] = value
  }
  if ((filters.ImageWidthMin ?? 0) > (filters.ImageWidthMax ?? Infinity)
    || (filters.ImageHeightMin ?? 0) > (filters.ImageHeightMax ?? Infinity)) return undefined
  const requestedShapes = raw.ImageShapes
  if (requestedShapes !== undefined) {
    if (!Array.isArray(requestedShapes)) return undefined
    const shapes = DOUBAO_IMAGE_SHAPES.filter(shape => requestedShapes.includes(shape))
    if (!shapes.length || shapes.length !== requestedShapes.length) return undefined
    filters.ImageShapes = shapes
  }
  return filters
}

/** Resolve the search fields sent to the provider.
 * @param value - Decoded search request.
 * @returns Validated provider input, or undefined when the request is invalid.
 */
export function resolveDoubaoInput(value: unknown): DoubaoSearchInput | undefined {
  const raw = record(value)
  const Query = string(raw.Query).trim()
  const { SearchType, Count, TimeRange, ContentFormats } = raw
  const controls = optionalObject(raw.QueryControl)
  const filters = optionalObject(raw.Filter)
  if (!Query || Array.from(Query).length > DOUBAO_QUERY_LIMIT || (SearchType !== 'web' && SearchType !== 'image')) return undefined
  if (Count !== undefined && (!positiveInteger(Count) || Count > DOUBAO_COUNT_LIMITS[SearchType])) return undefined
  if (!controls || !filters || (controls.QueryRewrite !== undefined && typeof controls.QueryRewrite !== 'boolean')) return undefined
  const common = { Query, ...(Count === undefined ? {} : { Count }),
    ...(typeof controls.QueryRewrite === 'boolean' ? { QueryControl: { QueryRewrite: controls.QueryRewrite } } : {}) }
  if (SearchType === 'image') {
    const Filter = imageFilters(filters)
    return Filter && { ...common, SearchType, ...(Object.keys(Filter).length ? { Filter } : {}) }
  }
  const Filter = webFilters(filters)
  const Industry = DOUBAO_INDUSTRIES.find(industry => industry === raw.Industry)
  if (!Filter || (raw.Industry !== undefined && !Industry)) return undefined
  if (TimeRange !== undefined && (typeof TimeRange !== 'string' || !validDoubaoTimeRange(TimeRange))) return undefined
  if (ContentFormats !== undefined && ContentFormats !== 'text' && ContentFormats !== 'markdown') return undefined
  return { ...common, SearchType, ...(Object.keys(Filter).length ? { Filter } : {}),
    ...(TimeRange ? { TimeRange } : {}), ...(Industry ? { Industry } : {}), ...(ContentFormats ? { ContentFormats } : {}) }
}

function resultOf(value: unknown, rank: number, kind: DoubaoSearchInput['SearchType']): SearchResult | undefined {
  const raw = record(value)
  const title = string(raw.Title)
  const url = publicUrl(raw.Url)
  const site = string(raw.SiteName)
  const passage = string(raw.Snippet)
  const summary = string(raw.Summary)
  const content = string(raw.Content)
  const relevance = score(raw.RankScore, 1)
  const authorityLabel = string(raw.AuthInfoDes)
  const common: SearchResult = { rank, title, url, site, date: string(raw.PublishTime), passage, content, links: [],
    ...(summary ? { summary } : {}), ...(relevance === undefined ? {} : { score: relevance }),
    ...(authorityLabel ? { authorityLabel } : {}) }
  if (kind === 'image') {
    const { Url, Width, Height } = record(raw.Image)
    const imageUrl = publicUrl(Url)
    if (!imageUrl) return undefined
    return { ...common, image: { url: imageUrl, ...(positiveInteger(Width) ? { width: Width } : {}),
      ...(positiveInteger(Height) ? { height: Height } : {}) } }
  }
  if (!title && !url && !site && !passage && !summary && !content) return undefined
  return common
}

function providerFailure(status: number, code: string, requestId?: string): Response {
  if (code === '10402' || code === '10403' || code === '10408' || code === '10409' || code === '10410') {
    return failure('notOpened', 502, requestId)
  }
  if (code === '10406' || code === '10412' || status === 402) return failure('insufficientBalance', 402, requestId)
  if (status === 401 || status === 403 || code === '10401') return failure('unauthorized', 502, requestId)
  if (status === 400 || status === 422 || code === '10400') return failure('invalid', 400, requestId)
  if (status === 429 || code === '700429') return failure('rateLimited', 429, requestId)
  if (status === 408 || status === 504) return failure('timeout', 504, requestId)
  return failure('upstream', 502, requestId)
}

async function searchResponse(response: Response, key: string, input: DoubaoSearchInput): Promise<Response> {
  const raw = record(await readProviderJson(response).catch(() => undefined))
  const metadata = record(raw.ResponseMetadata)
  const result = record(raw.Result)
  const id = string(metadata.RequestId) || string(result.LogId) || response.headers.get('x-tt-logid') || ''
  const requestId = /^[\w-]{1,100}$/.test(id) && !id.includes(key) ? id : undefined
  const error = record(metadata.Error)
  const code = string(error.Code) || (typeof error.CodeN === 'number' ? String(error.CodeN) : '')
  if (!response.ok || Object.keys(error).length) return providerFailure(response.status, code, requestId)
  const rows = input.SearchType === 'web' ? result.WebResults : result.ImageResults
  if (rows == null && result.ResultCount === 0) return reply({ results: [], ...(requestId ? { requestId } : {}) })
  if (!Array.isArray(rows)) return failure('upstream', 502, requestId)
  const results = rows.slice(0, DOUBAO_COUNT_LIMITS[input.SearchType])
    .flatMap((row: unknown, index) => resultOf(row, index + 1, input.SearchType) ?? [])
  if (rows.length && !results.length) return failure('upstream', 502, requestId)
  const output: SearchResponse = { results, ...(requestId ? { requestId } : {}) }
  return reply(output)
}

/** Create the Doubao Custom routes and saved API key.
 * @param fetchUpstream - Fetch transport for the official Volcengine endpoint.
 * @param keys - Durable key storage.
 * @param timeoutMs - Deadline including the upstream response body.
 * @returns Owner-only settings and search handlers plus activation disposal.
 */
export function createDoubaoRoutes(fetchUpstream: typeof fetch, keys: ProviderKeyStore, timeoutMs: number) {
  const { settings, run, dispose } = createProviderAccess(fetchUpstream, timeoutMs, keys, {
    validKey: value => value.length <= 256 && /^[a-z0-9._~+/-]+=*$/i.test(value),
  })
  return { settings, search: (request: Request) => run(request, ENDPOINT, resolveDoubaoInput, searchResponse), dispose }
}
