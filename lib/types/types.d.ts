/** Request and response values shared by the Host routes and the Web panel. */
import type { Branded } from '@deepseek-ai/dsh-brand';
/** Search fields sent to the DeepSeek Search API. */
export interface DeepSeekSearchInput {
    query: string;
    count: number;
    ori_question?: string;
}
/** Markdown returned from a user-initiated DeepSeek Fetch request. */
export interface PageContent {
    title: string;
    content: string;
}
/** Search tabs and their independently configured credentials. */
export declare const PROVIDERS: readonly ["deepseek", "yuanbao", "glm", "doubao", "kimi", "quark", "baidu"];
/** A search provider shown in the workbench. */
export type Provider = typeof PROVIDERS[number];
/** Quark uses the GLM credential because its requests go through BigModel. */
export type CredentialProvider = Exclude<Provider, 'quark'>;
/** Search fields supported by Kimi Basic. */
export interface KimiSearchInput {
    text_query: string;
    limit?: number;
    include_content?: boolean;
}
/** Search settings passed to Tencent. Optional filters use SearchPro's field names. */
export interface SearchInput {
    Query: string;
    Mode: 0 | 1 | 2;
    Cnt: 10 | 20 | 30 | 40 | 50;
    Freshness?: string;
    Site?: string;
    Industry?: 'gov' | 'news' | 'acad' | 'finance';
    Deeplinks?: true;
}
/** One page in the original service order. */
export interface SearchResult {
    rank: number;
    title: string;
    url: string;
    site: string;
    date: string;
    passage: string;
    content: string;
    summary?: string;
    score?: number;
    authority?: number;
    authorityLabel?: string;
    authorityScore?: number;
    image?: {
        url: string;
        width?: number;
        height?: number;
    };
    videoUrl?: string;
    resourceType?: 'web' | 'image' | 'video' | 'aladdin';
    links: Array<{
        title: string;
        url: string;
    }>;
}
/** A completed search and the service's returned plan and request identifiers. */
export interface SearchResponse {
    results: SearchResult[];
    version?: 'lite' | 'standard' | 'flagship';
    requestId?: string;
}
/** Plugin key presence and optional availability of the Harness login. */
export interface CredentialStatus {
    configured: boolean;
    harnessAccount?: boolean;
}
/** Known route failures and client transport failures. */
export type SearchError = 'unavailable' | 'hostRouteMissing' | 'invalid' | 'missingKey' | 'unauthorized' | 'notOpened' | 'serviceUnavailable' | 'projectMissing' | 'defaultProjectProtected' | 'invalidProjectName' | 'runMissing' | 'invalidOfficialDomains' | 'historyUnavailable' | 'credentialUnavailable' | 'historySaveFailed' | 'rateLimited' | 'insufficientBalance' | 'pageUnavailable' | 'timeout' | 'upstream' | 'cancelled' | 'sessionExpired' | 'creationModelMissing' | 'creationFailed' | 'creationOutputInvalid' | 'creationTimeout' | 'keywordMissing' | 'keywordLibraryUnavailable';
/** Project identifier scoped to a Harness profile. */
export type ProjectId = Branded<'GeoProjectId'>;
/** Initial project for the workbench and for callers that omit a project. */
export declare const DEFAULT_PROJECT_ID: ProjectId;
/** Identifier of one recorded search. */
export type RunId = Branded<'GeoRunId'>;
/** Search scope displayed in the workbench and history. */
export type SearchScope = Provider | 'all';
/** Project information returned by the Host. A null name denotes the built-in project. */
export interface GeoProject {
    id: ProjectId;
    name: string | null;
    officialDomains?: string[];
}
/** Optional metadata attached to existing search requests. */
export interface SearchContext {
    projectId: ProjectId;
    brand: string;
    keyword?: string;
}
/** Shared search controls used by all providers. */
export interface BatchSearchInput {
    query: string;
    count?: number;
    publishedWithin?: '' | 'oneYear';
}
/** Results or a failure from one provider. */
export interface ResultGroup extends SearchResponse {
    provider: Provider;
    error?: SearchError;
    status?: number;
}
/** Execution status of one recorded search. */
export type RunState = 'running' | 'succeeded' | 'empty' | 'partial' | 'failed' | 'cancelled' | 'interrupted';
/** History row without full result bodies. */
export interface RunSummary {
    id: RunId;
    createdAt: number;
    scope: SearchScope;
    query: string;
    brand: string;
    resultCount: number;
    failureCount: number;
    state: RunState;
}
/** Saved input and provider responses for one search. */
export interface SearchRun extends RunSummary {
    matchTerm: string;
    /** Resolved search parameters. Null means the original inputs were not recorded. */
    parameters: Record<string, unknown> | null;
    error?: SearchError;
    httpStatus?: number;
    groups: ResultGroup[];
}
/** One page of search history with an opaque continuation token. */
export interface HistoryPage {
    runs: RunSummary[];
    next?: RunId;
}
/** Exposure metrics over a single search sample. */
export interface ExposureMetrics {
    results: number;
    matches: number;
    bestRank: number | null;
    sources: number;
    official: number | null;
}
/** Whether an attempted platform returned usable search results. */
export type PlatformSampleState = 'results' | 'empty' | 'failed' | 'cancelled' | 'notReturned';
/** One platform's outcome and metrics, when it returned successfully. */
export interface PlatformSample {
    provider: Provider;
    state: PlatformSampleState;
    metrics: ExposureMetrics | null;
    error?: SearchError;
}
/** Latest attempt for one keyword, match target, scope, and set of search filters. */
export interface KeywordSample {
    id: RunId;
    query: string;
    matchTerm: string;
    scope: SearchScope;
    createdAt: number;
    parameters: Record<string, unknown> | null;
    metrics: ExposureMetrics;
    platforms: PlatformSample[];
}
/** A paged project report with one latest sample per comparable keyword. */
export interface KeywordReportPage {
    samples: KeywordSample[];
    next?: RunId;
}
/** The latest comparable attempt per Shanghai calendar day. */
export interface KeywordTrendPoint {
    date: string;
    platforms: PlatformSample[];
}
