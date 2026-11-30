/** Normalize project website configuration and match complete DNS labels. */

/** Convert a list of domain names or HTTP(S) site URLs to unique ASCII hostnames.
 * @param value - Project domain list from the request body.
 * @returns Normalized domains, or undefined when any entry is invalid.
 */
export function resolveOfficialDomains(value: unknown): string[] | undefined {
  if (!Array.isArray(value) || value.length > 20) return undefined
  const domains = new Set<string>()
  for (const entry of value) {
    if (typeof entry !== 'string' || entry.length > 512) return undefined
    const site = entry.trim()
    if (!site || /[\s\\]/.test(site)) return undefined
    const url = URL.parse(site.includes('://') ? site : `https://${site}`)
    if (!url || (url.protocol !== 'https:' && url.protocol !== 'http:') || url.username || url.password || url.port) return undefined
    const domain = url.hostname.toLowerCase().replace(/\.$/, '').replace(/^www\./, '')
    const labels = domain.split('.')
    if (domain.length > 253 || labels.length < 2 || !/[a-z]/.test(labels.at(-1) ?? '')
      || labels.some(label => !/^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$/.test(label))) return undefined
    domains.add(domain)
  }
  return [...domains]
}

/** Test whether a returned hostname belongs to a configured site.
 * @param host - Normalized hostname of a search result.
 * @param domains - Project's normalized official domains.
 * @returns Whether the host is an exact domain or a subdomain.
 */
export function isOfficialHost(host: string, domains: readonly string[]): boolean {
  return domains.some(domain => host === domain || host.endsWith(`.${domain}`))
}
