/** Normalize project website configuration and match complete DNS labels. */
/** Convert a list of domain names or HTTP(S) site URLs to unique ASCII hostnames.
 * @param value - Project domain list from the request body.
 * @returns Normalized domains, or undefined when any entry is invalid.
 */
export declare function resolveOfficialDomains(value: unknown): string[] | undefined;
/** Test whether a returned hostname belongs to a configured site.
 * @param host - Normalized hostname of a search result.
 * @param domains - Project's normalized official domains.
 * @returns Whether the host is an exact domain or a subdomain.
 */
export declare function isOfficialHost(host: string, domains: readonly string[]): boolean;
