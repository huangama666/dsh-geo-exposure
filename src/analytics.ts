/** Compute project reports from saved search samples without calling providers. */
import type { DatabaseSync } from 'node:sqlite'
import { isOfficialHost } from './domains.ts'
import { hostname, matchesBrand } from './matching.ts'
import { record } from './provider-access.ts'
import { PROVIDERS, type ExposureMetrics, type KeywordReportPage, type KeywordSample, type KeywordTrendPoint,
  type PlatformSample, type ResultGroup, type RunId, type SearchResult, type SearchScope } from './types.ts'

const PAGE_SIZE = 20
const DAY_MS = 86_400_000
const SHANGHAI_OFFSET = 8 * 3_600_000
const DAY = "date(created_at / 1000, 'unixepoch', '+8 hours')"
const TERM = "COALESCE(match_term, NULLIF(brand, ''), query)"
const FILTERS = "CASE WHEN scope = 'all' THEN json_remove(parameters, '$.dates') ELSE parameters END"
const COLUMNS = `id, query, scope, created_at, groups, parameters, ${TERM} AS term, ${DAY} AS day`

function dateStart(days: number): number {
  const today = Math.floor((Date.now() + SHANGHAI_OFFSET) / DAY_MS)
  return (today - days + 1) * DAY_MS - SHANGHAI_OFFSET
}

function measure(results: readonly SearchResult[], term: string, domains: readonly string[]): ExposureMetrics {
  const sources = new Set<string>()
  let matches = 0
  let bestRank: number | null = null
  let official = 0
  for (const result of results) {
    const url = URL.parse(result.url)
    if (url && (url.protocol === 'http:' || url.protocol === 'https:')) {
      url.hash = ''
      sources.add(url.href)
      if (isOfficialHost(hostname(url.href), domains)) official++
    }
    if (matchesBrand(result, term)) {
      matches++
      bestRank = Math.min(bestRank ?? result.rank, result.rank)
    }
  }
  return { results: results.length, matches, bestRank, sources: sources.size, official: domains.length > 0 ? official : null }
}

function sample(row: Record<string, unknown>, domains: readonly string[]): KeywordSample {
  const groups: ResultGroup[] = JSON.parse(String(row.groups))
  const scope = row.scope as SearchScope
  const term = String(row.term)
  const byProvider = new Map(groups.map(group => [group.provider, group]))
  const platforms = (scope === 'all' ? PROVIDERS : [scope]).map((provider): PlatformSample => {
    const group = byProvider.get(provider)
    if (!group) return { provider, state: 'notReturned', metrics: null }
    if (group.error) return { provider, state: group.error === 'cancelled' ? 'cancelled' : 'failed', metrics: null, error: group.error }
    return { provider, state: group.results.length > 0 ? 'results' : 'empty', metrics: measure(group.results, term, domains) }
  })
  return { id: String(row.id) as RunId, query: String(row.query), matchTerm: term, scope,
    createdAt: Number(row.created_at), parameters: row.parameters === null ? null : record(JSON.parse(String(row.parameters))),
    metrics: measure(groups.filter(group => !group.error).flatMap(group => group.results), term, domains), platforms }
}

/** List the latest saved sample per keyword, match target, scope and comparable filters.
 * @param db - Open project history database.
 * @param project - Requested project identifier.
 * @param domains - Current official domains for that project.
 * @param days - Number of Shanghai calendar days including today.
 * @param query - Optional literal keyword substring.
 * @param before - Previous page's final sample identifier, if any.
 * @returns The latest attempts in descending order and an optional cursor.
 */
export function keywordSamples(db: DatabaseSync, project: string, domains: readonly string[], days: number,
  query: string, before: string | null): KeywordReportPage {
  const rows = db.prepare(`
    WITH candidates AS (
      SELECT max(sequence) AS sequence
      FROM runs
      WHERE project_id = ? AND created_at >= ? AND instr(lower(query), lower(?)) > 0
      GROUP BY query, scope, ${TERM}, ${FILTERS}
    )
    SELECT ${COLUMNS} FROM candidates JOIN runs USING (sequence)
    WHERE (? IS NULL OR sequence < (SELECT sequence FROM runs WHERE project_id = ? AND id = ?))
    ORDER BY sequence DESC LIMIT ?
  `).all(project, dateStart(days), query, before, project, before, PAGE_SIZE + 1)
  const samples = rows.slice(0, PAGE_SIZE).map(row => sample(row, domains))
  const next = rows.length > PAGE_SIZE ? samples.at(-1)?.id : undefined
  return { samples, ...(next ? { next } : {}) }
}

/** List the latest comparable attempt on each sampled calendar day.
 * @param db - Open project history database.
 * @param project - Requested project identifier.
 * @param domains - Current official domains for that project.
 * @param days - Number of Shanghai calendar days including today.
 * @param id - A saved sample belonging to this project.
 * @returns Daily observations, or undefined when the sample was not found.
 */
export function keywordTrend(db: DatabaseSync, project: string, domains: readonly string[], days: number,
  id: string): KeywordTrendPoint[] | undefined {
  const anchor = db.prepare(`SELECT ${COLUMNS}, ${FILTERS} AS filters FROM runs WHERE project_id = ? AND id = ?`).get(project, id)
  if (!anchor) return undefined
  const start = dateStart(days)
  if (anchor.filters === null && Number(anchor.created_at) < start) return []
  const rows = anchor.filters === null ? [anchor] : db.prepare(`
    WITH daily AS (
      SELECT max(sequence) AS sequence FROM runs
      WHERE project_id = ? AND created_at >= ? AND query = ? AND scope = ? AND ${TERM} = ? AND ${FILTERS} = ?
      GROUP BY ${DAY}
    )
    SELECT ${COLUMNS} FROM daily JOIN runs USING (sequence) ORDER BY day
  `).all(project, start, String(anchor.query), String(anchor.scope), String(anchor.term), String(anchor.filters))
  return rows.map(row => ({ date: String(row.day), platforms: sample(row, domains).platforms }))
}
