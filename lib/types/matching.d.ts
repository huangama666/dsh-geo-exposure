import type { SearchResult } from './types.ts';
/** Read a source hostname for display and grouping.
 * @param href - Result URL.
 * @returns Normalized hostname or an empty string.
 */
export declare function hostname(href: string): string;
/** Test an exact domain suffix or a case-insensitive text mention.
 * @param result - Ranked search result.
 * @param brand - Brand text or domain.
 * @returns Whether this result matches the tracked brand.
 */
export declare function matchesBrand(result: SearchResult, brand: string): boolean;
