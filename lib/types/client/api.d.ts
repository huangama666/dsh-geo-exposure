/** Same-origin Web requests; the credential endpoint returns presence only. */
import type { GlmSearchInput } from '../glm-options.ts';
import type { BaiduSearchInput } from '../baidu-options.ts';
import type { DoubaoSearchInput } from '../doubao-options.ts';
import { type CreationSubject, type DraftStreamFrame, type KeywordAnalysis, type KeywordArticle, type KeywordCandidate, type KeywordId, type SavedKeyword } from '../creation-options.ts';
import type { BatchSearchInput, CredentialProvider, CredentialStatus, DeepSeekSearchInput, GeoProject, HistoryPage, KeywordReportPage, KeywordTrendPoint, KimiSearchInput, PageContent, ProjectId, ResultGroup, RunId, SearchContext, SearchError, SearchInput, SearchResponse, SearchRun } from '../types.ts';
/** A localized failure key and optional provider request identifier. */
export declare class ApiError extends Error {
    readonly code: SearchError;
    readonly requestId?: string | undefined;
    readonly historySaveFailed: boolean;
    /** @param code - Error dictionary key.
     * @param requestId - Provider request identifier for troubleshooting.
     * @param historySaveFailed - Whether a separate history write also failed.
     */
    constructor(code: SearchError, requestId?: string | undefined, historySaveFailed?: boolean);
}
type SearchOutcome<T> = {
    result: T;
    historySaveFailed: boolean;
};
/** Generate candidates for one seed via the Harness default model.
 * @param seed - Topic or phrase to expand.
 * @param count - Number of candidates to generate.
 * @param signal - Cancels the generation request.
 * @returns Long-tail terms paired with GEO questions and search intent.
 */
export declare function expandKeywords(seed: string, count: number, signal: AbortSignal): Promise<{
    keywords: KeywordCandidate[];
}>;
/** Analyze a saved or manually entered keyword using the Harness default model.
 * @param subject - Keyword source and optional reference material.
 * @param signal - Cancels the generation request.
 * @returns An editable editorial plan.
 */
export declare function analyzeKeyword(subject: CreationSubject, signal: AbortSignal): Promise<KeywordAnalysis>;
type DraftProgress = Extract<DraftStreamFrame, {
    type: 'reset' | 'delta';
}>;
/** Write from the user's current plan, including edits to its title and outline.
 * @param subject - Keyword source and reference material used for analysis.
 * @param analysis - Reviewed editorial plan.
 * @param signal - Cancels the generation request.
 * @param onProgress - Displays streamed model text until the final article is ready.
 * @returns Article title, summary, and Markdown body.
 */
export declare function writeKeywordArticle(subject: CreationSubject, analysis: KeywordAnalysis, signal: AbortSignal, onProgress: (frame: DraftProgress) => void): Promise<KeywordArticle>;
/** Read adopted keywords for a project, newest first.
 * @param projectId - Project owning the library.
 * @param signal - Cancels the browser request.
 * @returns Saved keywords in library order.
 */
export declare function keywordLibrary(projectId: ProjectId, signal: AbortSignal): Promise<SavedKeyword[]>;
/** Adopt a candidate into a project, preserving any existing equivalent keyword.
 * @param projectId - Target project.
 * @param keyword - Candidate to adopt.
 * @param signal - Cancels the browser request.
 * @returns The saved keyword.
 */
export declare function adoptKeyword(projectId: ProjectId, keyword: KeywordCandidate, signal: AbortSignal): Promise<SavedKeyword>;
/** Delete a saved keyword by ID within its owning project.
 * @param projectId - Project owning the keyword.
 * @param keywordId - Keyword to delete.
 * @param signal - Cancels the browser request.
 */
export declare function deleteKeyword(projectId: ProjectId, keywordId: KeywordId, signal: AbortSignal): Promise<void>;
/** Get key presence or replace it; null removes the stored key.
 * @param provider - Credential owner.
 * @param signal - Cancels the browser request.
 * @param key - Omit to read presence, or pass a replacement or null.
 * @returns The current key presence and optional Harness login availability.
 */
export declare function credential(provider: CredentialProvider, signal: AbortSignal, key?: string | null): Promise<CredentialStatus>;
/** Submit a search to the authenticated Host.
 * @param input - SearchPro filters and query.
 * @param geo - Project and optional brand matching metadata.
 * @returns Search results in service order.
 */
export declare function search(input: SearchInput, geo: SearchContext): Promise<SearchOutcome<SearchResponse>>;
/** Submit an official DeepSeek search through the authenticated Host.
 * @param input - Search phrase, result limit, and optional original question.
 * @param geo - Project and optional brand matching metadata.
 * @returns Ranked DeepSeek results.
 */
export declare function searchDeepSeek(input: DeepSeekSearchInput, geo: SearchContext): Promise<SearchOutcome<SearchResponse>>;
/** Submit a GLM search through the authenticated Host.
 * @param input - BigModel search query and applicable filters.
 * @param geo - Project and optional brand matching metadata.
 * @returns Ranked BigModel results.
 */
export declare function searchGlm(input: GlmSearchInput, geo: SearchContext): Promise<SearchOutcome<SearchResponse>>;
/** Submit a Doubao Custom search through the authenticated Host.
 * @param input - Webpage or image query and applicable filters.
 * @param geo - Project and optional brand matching metadata.
 * @returns Doubao results in the returned order.
 */
export declare function searchDoubao(input: DoubaoSearchInput, geo: SearchContext): Promise<SearchOutcome<SearchResponse>>;
/** Submit a Kimi Basic search through the authenticated Host.
 * @param input - Search text, result limit, and optional content flag.
 * @param geo - Project and optional brand matching metadata.
 * @returns Kimi results in the returned order.
 */
export declare function searchKimi(input: KimiSearchInput, geo: SearchContext): Promise<SearchOutcome<SearchResponse>>;
/** Submit a Baidu search through the authenticated Host.
 * @param input - Search text, edition, resource limits and filters.
 * @param geo - Project and optional brand matching metadata.
 * @returns Baidu references in the returned order.
 */
export declare function searchBaidu(input: BaiduSearchInput, geo: SearchContext): Promise<SearchOutcome<SearchResponse>>;
/** Fetch the Markdown of a selected result through DeepSeek.
 * @param url - Selected result URL.
 * @param signal - Cancels the browser request.
 * @returns The fetched title and Markdown.
 */
export declare function fetchPage(url: string, signal: AbortSignal): Promise<PageContent>;
/** Search all configured providers and save the grouped response.
 * @param input - Common query, count and optional publication window.
 * @param geo - Project and optional brand matching metadata.
 * @returns Independent result arrays and failures by provider.
 */
export declare function searchAll(input: BatchSearchInput, geo: SearchContext): Promise<SearchOutcome<ResultGroup[]>>;
/** Load projects in this profile.
 * @param signal - Cancels the browser request.
 * @returns Available projects.
 */
export declare function projects(signal: AbortSignal): Promise<GeoProject[]>;
/** Create a project in the active profile.
 * @param name - Project name.
 * @param officialDomains - Sites to count as official sources.
 * @param signal - Cancels the browser request.
 * @returns The saved project.
 */
export declare function createProject(name: string, officialDomains: string[], signal: AbortSignal): Promise<GeoProject>;
/** Replace a project's official domains.
 * @param projectId - Project to update.
 * @param officialDomains - Complete replacement list.
 * @param signal - Cancels the browser request.
 * @returns The updated project.
 */
export declare function saveOfficialDomains(projectId: ProjectId, officialDomains: string[], signal: AbortSignal): Promise<GeoProject>;
/** Update the name of a saved project.
 * @param projectId - Project to rename.
 * @param name - Replacement project name.
 * @param signal - Cancels the browser request.
 * @returns The updated project.
 */
export declare function renameProject(projectId: ProjectId, name: string, signal: AbortSignal): Promise<GeoProject>;
/** Delete a project and its saved searches.
 * @param projectId - Project to delete.
 * @param signal - Cancels the browser request.
 */
export declare function deleteProject(projectId: ProjectId, signal: AbortSignal): Promise<void>;
/** Load saved keyword metrics for a project and period.
 * @param input - Project, date range, keyword filter and optional page cursor.
 * @param signal - Cancels the browser request.
 * @returns The current page of keyword samples.
 */
export declare function keywordReport(input: {
    projectId: ProjectId;
    days: string;
    query: string;
    before: RunId | undefined;
}, signal: AbortSignal): Promise<KeywordReportPage>;
/** Load daily samples for one comparable keyword and its search settings.
 * @param projectId - Project owning the selected sample.
 * @param days - Shanghai calendar period.
 * @param runId - Selected sample identifier.
 * @param signal - Cancels the browser request.
 * @returns Daily platform observations.
 */
export declare function keywordTrend(projectId: ProjectId, days: string, runId: RunId, signal: AbortSignal): Promise<KeywordTrendPoint[]>;
/** Read the newest summaries for a project.
 * @param projectId - Project to read.
 * @param signal - Cancels the browser request.
 * @param before - Older page cursor.
 * @returns Summaries and an optional continuation token.
 */
export declare function history(projectId: ProjectId, signal: AbortSignal, before?: RunId): Promise<HistoryPage>;
/** Read a saved search by its project and run identifier.
 * @param projectId - Project owning the search.
 * @param runId - Completed search to load.
 * @param signal - Cancels the browser request.
 * @returns Saved query and complete provider results.
 */
export declare function savedRun(projectId: ProjectId, runId: RunId, signal: AbortSignal): Promise<SearchRun>;
export {};
