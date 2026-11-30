/** Shared limits and engine capabilities for the BigModel Web Search API. */
export const GLM_QUERY_LIMIT = 70
export const GLM_ENGINES = ['search_std', 'search_pro', 'search_pro_sogou', 'search_pro_quark'] as const
export const GLM_RECENCY = ['noLimit', 'oneDay', 'oneWeek', 'oneMonth', 'oneYear'] as const
export const GLM_CONTENT_SIZES = ['medium', 'high'] as const
export const GLM_SOGOU_COUNTS = [10, 20, 30, 40, 50] as const

/** Request fields forwarded to BigModel Web Search. */
export interface GlmSearchInput {
  search_query: string
  search_engine: typeof GLM_ENGINES[number]
  search_intent: boolean
  count?: number
  search_domain_filter?: string
  search_recency_filter?: typeof GLM_RECENCY[number]
  content_size?: typeof GLM_CONTENT_SIZES[number]
}

/** Whether BigModel applies a result limit for the selected filters.
 * @param engine - Selected search engine.
 * @param domain - Optional domain filter.
 * @param recency - Optional publication range.
 * @returns Whether the request can specify a result limit.
 */
export function glmAllowsCount(engine: GlmSearchInput['search_engine'], domain: string, recency?: GlmSearchInput['search_recency_filter']): boolean {
  return engine !== 'search_pro_quark' && !(domain.trim() && recency && recency !== 'noLimit')
}
