/** Request fields shared by the Doubao Custom form and Host. */

/** Maximum Unicode characters in one Doubao query. */
export const DOUBAO_QUERY_LIMIT = 100
/** Custom result caps for webpage and image searches. */
export const DOUBAO_COUNT_LIMITS = { web: 50, image: 5 } as const
/** Relative publication windows accepted by the API. */
export const DOUBAO_WINDOWS = ['OneDay', 'OneWeek', 'OneMonth', 'OneYear'] as const
/** Industry restrictions accepted by the API. */
export const DOUBAO_INDUSTRIES = ['finance', 'game', 'health', 'gov'] as const
/** Provider image shape values. */
export const DOUBAO_IMAGE_SHAPES = ['横长方形', '竖长方形', '方形'] as const
/** Limits on explicit domain filters. */
export const DOUBAO_DOMAIN_LIMITS = { Sites: 20, BlockHosts: 5 } as const

/** Site restrictions use complete hostnames separated by pipes. */
export interface DoubaoWebFilters {
  NeedContent?: boolean
  NeedUrl?: boolean
  Sites?: string
  BlockHosts?: string
  AuthInfoLevel?: 0 | 1
  IcpHostOnly?: boolean
}

/** Image bounds are inclusive pixel dimensions. */
export interface DoubaoImageFilters {
  ImageWidthMin?: number
  ImageWidthMax?: number
  ImageHeightMin?: number
  ImageHeightMax?: number
  ImageShapes?: Array<typeof DOUBAO_IMAGE_SHAPES[number]>
}

type SharedSearch = {
  Query: string
  Count?: number
  QueryControl?: { QueryRewrite: boolean }
}

/** Custom searches accept different filters for webpages and images. */
export type DoubaoSearchInput = SharedSearch & (
  | {
    SearchType: 'web'
    Filter?: DoubaoWebFilters
    TimeRange?: string
    Industry?: typeof DOUBAO_INDUSTRIES[number]
    ContentFormats?: 'text' | 'markdown'
  }
  | {
    SearchType: 'image'
    Filter?: DoubaoImageFilters
  }
)

const DOMAIN = /^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?(?:\.[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?)+$/i

/** Check full domain names without accepting URLs or wildcard patterns.
 * @param value - Pipe-separated domains.
 * @param limit - Maximum allowed domains in this filter.
 * @returns Whether the value can be sent as a domain filter.
 */
export function validDoubaoDomains(value: string, limit: number): boolean {
  const domains = value.split('|')
  return domains.length <= limit && domains.every(domain => domain.length <= 253 && DOMAIN.test(domain))
}

/** Check a relative window or an inclusive range of real calendar dates.
 * @param value - Custom publication filter value.
 * @returns Whether the API supports the requested window.
 */
export function validDoubaoTimeRange(value: string): boolean {
  if (DOUBAO_WINDOWS.some(window => window === value)) return true
  const [start, end, extra] = value.split('..')
  return start !== undefined && end !== undefined && extra === undefined && start <= end && [start, end].every((day) => {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(day)) return false
    const date = new Date(`${day}T00:00:00Z`)
    return Number.isFinite(date.getTime()) && date.toISOString().slice(0, 10) === day
  })
}
