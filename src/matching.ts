/** Shared source and brand matching for search and history. */
import { isOfficialHost } from './domains.ts'
import type { SearchResult } from './types.ts'

/** Read a source hostname for display and grouping.
 * @param href - Result URL.
 * @returns Normalized hostname or an empty string.
 */
export function hostname(href: string): string {
  return URL.parse(href)?.hostname.toLowerCase().replace(/\.$/, '').replace(/^www\./, '') ?? ''
}

/** Test an exact domain suffix or a case-insensitive text mention.
 * @param result - Ranked search result.
 * @param brand - Brand text or domain.
 * @returns Whether this result matches the tracked brand.
 */
export function matchesBrand(result: SearchResult, brand: string): boolean {
  const term = brand.trim().toLowerCase()
  if (!term) return false
  if (/^[a-z0-9.-]+\.[a-z]{2,}$/.test(term)) {
    const host = hostname(result.url)
    const domain = term.replace(/^www\./, '')
    return isOfficialHost(host, [domain])
  }
  return [result.title, result.site, result.passage, result.summary, result.content].some(value => value?.toLowerCase().includes(term))
}
