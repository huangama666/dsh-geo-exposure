/** Search fields shared by the Baidu tab and the Qianfan adapter. */

/** The API counts Han characters twice within this search limit. */
export const BAIDU_QUERY_LIMIT = 72
/** Search editions exposed by the Qianfan endpoint. */
export const BAIDU_EDITIONS = ['standard', 'turbo', 'pro'] as const
/** Per-resource limits for a single search. */
export const BAIDU_RESOURCE_LIMITS = { web: 50, video: 10, image: 30, aladdin: 5 } as const
/** Relative publication windows. */
export const BAIDU_RECENCY = ['week', 'month', 'semiyear', 'year'] as const
/** Content regions available in Turbo. */
export const BAIDU_REGIONS = ['domestic', 'abroad', 'auto'] as const
/** Qianfan codes for image filters. */
export const BAIDU_IMAGE_FILTERS = { size: [4, 5, 6, 7], ratio: [1, 2, 3, 4, 5], format: [2, 3, 4, 5, 6] } as const

/** Resource types with independent result limits. */
export type BaiduResource = keyof typeof BAIDU_RESOURCE_LIMITS

/** Search options from the form. The Host forwards only fields allowed by the edition. */
export interface BaiduSearchInput {
  query: string
  edition: typeof BAIDU_EDITIONS[number]
  counts: Partial<Record<BaiduResource, number>>
  recency?: typeof BAIDU_RECENCY[number]
  dates?: { start: string; end: string }
  sites?: string[]
  blocked?: string[]
  city?: string
  region?: typeof BAIDU_REGIONS[number]
  safe?: boolean
  rewrite?: boolean
  deep?: boolean
  chunks?: number
  configId?: string
  image?: { size?: number; ratio?: number; format?: number; simi_threshold?: number }
}

/** Calculate the documented search input length.
 * @param query - Search text.
 * @returns Number of characters counting Han characters as two.
 */
export function baiduQueryLength(query: string): number {
  return Array.from(query).reduce((length, char) => length + (/\p{Script=Han}/u.test(char) ? 2 : 1), 0)
}
