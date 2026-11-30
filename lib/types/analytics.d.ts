/** Compute project reports from saved search samples without calling providers. */
import type { DatabaseSync } from 'node:sqlite';
import { type KeywordReportPage, type KeywordTrendPoint } from './types.ts';
/** List the latest saved sample per keyword, match target, scope and comparable filters.
 * @param db - Open project history database.
 * @param project - Requested project identifier.
 * @param domains - Current official domains for that project.
 * @param days - Number of Shanghai calendar days including today.
 * @param query - Optional literal keyword substring.
 * @param before - Previous page's final sample identifier, if any.
 * @returns The latest attempts in descending order and an optional cursor.
 */
export declare function keywordSamples(db: DatabaseSync, project: string, domains: readonly string[], days: number, query: string, before: string | null): KeywordReportPage;
/** List the latest comparable attempt on each sampled calendar day.
 * @param db - Open project history database.
 * @param project - Requested project identifier.
 * @param domains - Current official domains for that project.
 * @param days - Number of Shanghai calendar days including today.
 * @param id - A saved sample belonging to this project.
 * @returns Daily observations, or undefined when the sample was not found.
 */
export declare function keywordTrend(db: DatabaseSync, project: string, domains: readonly string[], days: number, id: string): KeywordTrendPoint[] | undefined;
