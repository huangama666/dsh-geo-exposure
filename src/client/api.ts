/** Same-origin Web requests; the credential endpoint returns presence only. */
import type { GlmSearchInput } from '../glm-options.ts'
import type { BaiduSearchInput } from '../baidu-options.ts'
import type { DoubaoSearchInput } from '../doubao-options.ts'
import { CREATION_LIMITS, DRAFT_STREAM_TYPE, draftStreamErrors, draftTextFields, resolveArticle,
  type CreationInput, type CreationSubject, type DraftStreamFrame, type KeywordAnalysis, type KeywordArticle,
  type KeywordCandidate, type KeywordId, type SavedKeyword } from '../creation-options.ts'
import {
  ANALYTICS_PATH, BAIDU_SEARCH_PATH, BAIDU_SETTINGS_PATH, BATCH_SEARCH_PATH, CREATION_PATH, HISTORY_PATH, HISTORY_FAILURE_HEADER, PROJECTS_PATH, DEEPSEEK_FETCH_PATH, DEEPSEEK_SEARCH_PATH, DEEPSEEK_SETTINGS_PATH,
  DOUBAO_SEARCH_PATH, DOUBAO_SETTINGS_PATH, GLM_SEARCH_PATH, GLM_SETTINGS_PATH, KEYWORDS_PATH, KIMI_SEARCH_PATH, KIMI_SETTINGS_PATH, SEARCH_PATH, SETTINGS_PATH,
} from '../paths.ts'
import type { BatchSearchInput, CredentialProvider, CredentialStatus, DeepSeekSearchInput, GeoProject, HistoryPage,
  KeywordReportPage, KeywordTrendPoint, KimiSearchInput, PageContent, ProjectId, ResultGroup, RunId, SearchContext, SearchError, SearchInput, SearchResponse, SearchRun } from '../types.ts'

/** A localized failure key and optional provider request identifier. */
export class ApiError extends Error {
  /** @param code - Error dictionary key.
   * @param requestId - Provider request identifier for troubleshooting.
   * @param historySaveFailed - Whether a separate history write also failed.
   */
  constructor(readonly code: SearchError, readonly requestId?: string, readonly historySaveFailed = false) { super(code) }
}

const credentialPaths: Record<CredentialProvider, string> = {
  deepseek: DEEPSEEK_SETTINGS_PATH, yuanbao: SETTINGS_PATH, glm: GLM_SETTINGS_PATH, doubao: DOUBAO_SETTINGS_PATH, kimi: KIMI_SETTINGS_PATH,
  baidu: BAIDU_SETTINGS_PATH,
}

type SearchOutcome<T> = { result: T; historySaveFailed: boolean }

async function request(path: string, signal: AbortSignal | undefined, body?: object, accept?: string): Promise<Response> {
  const response = await fetch(path, {
    method: body === undefined ? 'GET' : 'POST', credentials: 'same-origin', ...(signal && { signal }),
    ...(body === undefined ? {} : { headers: { 'content-type': 'application/json', ...(accept && { accept }) }, body: JSON.stringify(body) }),
  })
  if (response.status === 401 || response.status === 403) throw new ApiError('sessionExpired')
  if (!response.ok) {
    const error: { error?: SearchError; requestId?: string } = await response.json().catch(() => ({}))
    throw new ApiError(error.error ?? (response.status === 404 ? 'hostRouteMissing' : 'unavailable'), error.requestId, response.headers.has(HISTORY_FAILURE_HEADER))
  }
  return response
}

async function call<T>(path: string, signal: AbortSignal | undefined, body?: object): Promise<T> {
  return (await request(path, signal, body)).json()
}

async function searchCall<T>(path: string, input: object, geo: SearchContext): Promise<SearchOutcome<T>> {
  const response = await request(path, undefined, { ...input, geo })
  return { result: await response.json(), historySaveFailed: response.headers.has(HISTORY_FAILURE_HEADER) }
}

/** Generate candidates for one seed via the Harness default model.
 * @param seed - Topic or phrase to expand.
 * @param count - Number of candidates to generate.
 * @param signal - Cancels the generation request.
 * @returns Long-tail terms paired with GEO questions and search intent.
 */
export function expandKeywords(seed: string, count: number, signal: AbortSignal): Promise<{ keywords: KeywordCandidate[] }> {
  return call(CREATION_PATH, signal, { kind: 'expand', seed, count } satisfies CreationInput)
}

/** Analyze a saved or manually entered keyword using the Harness default model.
 * @param subject - Keyword source and optional reference material.
 * @param signal - Cancels the generation request.
 * @returns An editable editorial plan.
 */
export function analyzeKeyword(subject: CreationSubject, signal: AbortSignal): Promise<KeywordAnalysis> {
  return call(CREATION_PATH, signal, { kind: 'analyze', ...subject } satisfies CreationInput)
}

type DraftProgress = Extract<DraftStreamFrame, { type: 'reset' | 'delta' }>

async function readDraftStream(
  body: ReadableStream<Uint8Array>, signal: AbortSignal, onProgress: (frame: DraftProgress) => void,
): Promise<KeywordArticle> {
  const reader = body.getReader()
  const decoder = new TextDecoder('utf-8', { fatal: true })
  const limits = CREATION_LIMITS
  const maxFrame = (limits.title + limits.summary + limits.body) * 6 + 1024
  const read = { summary: 0, body: 0 }
  let pending = ''
  try {
    for (;;) {
      const chunk = await reader.read()
      signal.throwIfAborted()
      if (chunk.done) throw new ApiError('creationFailed')
      const lines = (pending + decoder.decode(chunk.value, { stream: true })).split('\n')
      pending = lines.pop() ?? ''
      if (pending.length > maxFrame) throw new ApiError('creationOutputInvalid')
      for (const line of lines) {
        if (!line.trim()) continue
        if (line.length > maxFrame) throw new ApiError('creationOutputInvalid')
        const frame: unknown = JSON.parse(line)
        if (!frame || typeof frame !== 'object' || !('type' in frame)) throw new ApiError('creationOutputInvalid')
        if (frame.type === 'reset') {
          read.summary = read.body = 0
          onProgress({ type: 'reset' })
          continue
        }
        if (frame.type === 'error' && 'error' in frame) {
          const error = draftStreamErrors.find(code => code === frame.error)
          if (error) throw new ApiError(error)
        }
        if (frame.type === 'article' && 'article' in frame) {
          const article = resolveArticle(frame.article)
          if (article) return article
        }
        if (frame.type === 'delta' && 'field' in frame && 'text' in frame && typeof frame.text === 'string' && frame.text) {
          const field = draftTextFields.find(key => key === frame.field)
          if (field && read[field] + frame.text.length <= limits[field]) {
            read[field] += frame.text.length
            onProgress({ type: 'delta', field, text: frame.text })
            continue
          }
        }
        throw new ApiError('creationOutputInvalid')
      }
    }
  } finally {
    void reader.cancel().catch(() => undefined)
    reader.releaseLock()
  }
}

/** Write from the user's current plan, including edits to its title and outline.
 * @param subject - Keyword source and reference material used for analysis.
 * @param analysis - Reviewed editorial plan.
 * @param signal - Cancels the generation request.
 * @param onProgress - Displays streamed model text until the final article is ready.
 * @returns Article title, summary, and Markdown body.
 */
export async function writeKeywordArticle(
  subject: CreationSubject, analysis: KeywordAnalysis, signal: AbortSignal, onProgress: (frame: DraftProgress) => void,
): Promise<KeywordArticle> {
  const response = await request(CREATION_PATH, signal, { kind: 'draft', ...subject, analysis } satisfies CreationInput, DRAFT_STREAM_TYPE)
  if (response.headers.get('content-type')?.split(';', 1)[0] === DRAFT_STREAM_TYPE) {
    if (!response.body) throw new ApiError('creationFailed')
    return readDraftStream(response.body, signal, onProgress)
  }
  const article = resolveArticle(await response.json())
  if (!article) throw new ApiError('creationOutputInvalid')
  return article
}

/** Read adopted keywords for a project, newest first.
 * @param projectId - Project owning the library.
 * @param signal - Cancels the browser request.
 * @returns Saved keywords in library order.
 */
export function keywordLibrary(projectId: ProjectId, signal: AbortSignal): Promise<SavedKeyword[]> {
  return call(`${KEYWORDS_PATH}?${new URLSearchParams({ projectId })}`, signal)
}

/** Adopt a candidate into a project, preserving any existing equivalent keyword.
 * @param projectId - Target project.
 * @param keyword - Candidate to adopt.
 * @param signal - Cancels the browser request.
 * @returns The saved keyword.
 */
export function adoptKeyword(projectId: ProjectId, keyword: KeywordCandidate, signal: AbortSignal): Promise<SavedKeyword> {
  return call(KEYWORDS_PATH, signal, { action: 'adopt', projectId, keyword })
}

/** Delete a saved keyword by ID within its owning project.
 * @param projectId - Project owning the keyword.
 * @param keywordId - Keyword to delete.
 * @param signal - Cancels the browser request.
 */
export async function deleteKeyword(projectId: ProjectId, keywordId: KeywordId, signal: AbortSignal): Promise<void> {
  await request(KEYWORDS_PATH, signal, { action: 'delete', projectId, keywordId })
}

/** Get key presence or replace it; null removes the stored key.
 * @param provider - Credential owner.
 * @param signal - Cancels the browser request.
 * @param key - Omit to read presence, or pass a replacement or null.
 * @returns The current key presence and optional Harness login availability.
 */
export function credential(provider: CredentialProvider, signal: AbortSignal, key?: string | null): Promise<CredentialStatus> {
  return call(credentialPaths[provider], signal, key === undefined ? undefined : { key })
}

/** Submit a search to the authenticated Host.
 * @param input - SearchPro filters and query.
 * @param geo - Project and optional brand matching metadata.
 * @returns Search results in service order.
 */
export function search(input: SearchInput, geo: SearchContext): Promise<SearchOutcome<SearchResponse>> {
  return searchCall(SEARCH_PATH, input, geo)
}

/** Submit an official DeepSeek search through the authenticated Host.
 * @param input - Search phrase, result limit, and optional original question.
 * @param geo - Project and optional brand matching metadata.
 * @returns Ranked DeepSeek results.
 */
export function searchDeepSeek(input: DeepSeekSearchInput, geo: SearchContext): Promise<SearchOutcome<SearchResponse>> {
  return searchCall(DEEPSEEK_SEARCH_PATH, input, geo)
}

/** Submit a GLM search through the authenticated Host.
 * @param input - BigModel search query and applicable filters.
 * @param geo - Project and optional brand matching metadata.
 * @returns Ranked BigModel results.
 */
export function searchGlm(input: GlmSearchInput, geo: SearchContext): Promise<SearchOutcome<SearchResponse>> {
  return searchCall(GLM_SEARCH_PATH, input, geo)
}

/** Submit a Doubao Custom search through the authenticated Host.
 * @param input - Webpage or image query and applicable filters.
 * @param geo - Project and optional brand matching metadata.
 * @returns Doubao results in the returned order.
 */
export function searchDoubao(input: DoubaoSearchInput, geo: SearchContext): Promise<SearchOutcome<SearchResponse>> {
  return searchCall(DOUBAO_SEARCH_PATH, input, geo)
}

/** Submit a Kimi Basic search through the authenticated Host.
 * @param input - Search text, result limit, and optional content flag.
 * @param geo - Project and optional brand matching metadata.
 * @returns Kimi results in the returned order.
 */
export function searchKimi(input: KimiSearchInput, geo: SearchContext): Promise<SearchOutcome<SearchResponse>> {
  return searchCall(KIMI_SEARCH_PATH, input, geo)
}

/** Submit a Baidu search through the authenticated Host.
 * @param input - Search text, edition, resource limits and filters.
 * @param geo - Project and optional brand matching metadata.
 * @returns Baidu references in the returned order.
 */
export function searchBaidu(input: BaiduSearchInput, geo: SearchContext): Promise<SearchOutcome<SearchResponse>> {
  return searchCall(BAIDU_SEARCH_PATH, input, geo)
}

/** Fetch the Markdown of a selected result through DeepSeek.
 * @param url - Selected result URL.
 * @param signal - Cancels the browser request.
 * @returns The fetched title and Markdown.
 */
export function fetchPage(url: string, signal: AbortSignal): Promise<PageContent> {
  return call(DEEPSEEK_FETCH_PATH, signal, { url })
}

/** Search all configured providers and save the grouped response.
 * @param input - Common query, count and optional publication window.
 * @param geo - Project and optional brand matching metadata.
 * @returns Independent result arrays and failures by provider.
 */
export function searchAll(input: BatchSearchInput, geo: SearchContext): Promise<SearchOutcome<ResultGroup[]>> {
  return searchCall(BATCH_SEARCH_PATH, input, geo)
}

/** Load projects in this profile.
 * @param signal - Cancels the browser request.
 * @returns Available projects.
 */
export function projects(signal: AbortSignal): Promise<GeoProject[]> {
  return call(PROJECTS_PATH, signal)
}

/** Create a project in the active profile.
 * @param name - Project name.
 * @param officialDomains - Sites to count as official sources.
 * @param signal - Cancels the browser request.
 * @returns The saved project.
 */
export function createProject(name: string, officialDomains: string[], signal: AbortSignal): Promise<GeoProject> {
  return call(PROJECTS_PATH, signal, { name, officialDomains })
}

/** Replace a project's official domains.
 * @param projectId - Project to update.
 * @param officialDomains - Complete replacement list.
 * @param signal - Cancels the browser request.
 * @returns The updated project.
 */
export function saveOfficialDomains(projectId: ProjectId, officialDomains: string[], signal: AbortSignal): Promise<GeoProject> {
  return call(PROJECTS_PATH, signal, { projectId, officialDomains })
}

/** Update the name of a saved project.
 * @param projectId - Project to rename.
 * @param name - Replacement project name.
 * @param signal - Cancels the browser request.
 * @returns The updated project.
 */
export function renameProject(projectId: ProjectId, name: string, signal: AbortSignal): Promise<GeoProject> {
  return call(PROJECTS_PATH, signal, { projectId, name })
}

/** Delete a project and its saved searches.
 * @param projectId - Project to delete.
 * @param signal - Cancels the browser request.
 */
export async function deleteProject(projectId: ProjectId, signal: AbortSignal): Promise<void> {
  await request(PROJECTS_PATH, signal, { action: 'delete', projectId })
}

/** Load saved keyword metrics for a project and period.
 * @param input - Project, date range, keyword filter and optional page cursor.
 * @param signal - Cancels the browser request.
 * @returns The current page of keyword samples.
 */
export function keywordReport(input: { projectId: ProjectId; days: string; query: string; before: RunId | undefined },
  signal: AbortSignal): Promise<KeywordReportPage> {
  const params = new URLSearchParams({ projectId: input.projectId, days: input.days, query: input.query })
  if (input.before) params.set('before', input.before)
  return call(`${ANALYTICS_PATH}?${params}`, signal)
}

/** Load daily samples for one comparable keyword and its search settings.
 * @param projectId - Project owning the selected sample.
 * @param days - Shanghai calendar period.
 * @param runId - Selected sample identifier.
 * @param signal - Cancels the browser request.
 * @returns Daily platform observations.
 */
export function keywordTrend(projectId: ProjectId, days: string, runId: RunId, signal: AbortSignal): Promise<KeywordTrendPoint[]> {
  return call(`${ANALYTICS_PATH}?${new URLSearchParams({ projectId, days, runId })}`, signal)
}

/** Read the newest summaries for a project.
 * @param projectId - Project to read.
 * @param signal - Cancels the browser request.
 * @param before - Older page cursor.
 * @returns Summaries and an optional continuation token.
 */
export function history(projectId: ProjectId, signal: AbortSignal, before?: RunId): Promise<HistoryPage> {
  const query = new URLSearchParams({ projectId })
  if (before) query.set('before', before)
  return call(`${HISTORY_PATH}?${query}`, signal)
}

/** Read a saved search by its project and run identifier.
 * @param projectId - Project owning the search.
 * @param runId - Completed search to load.
 * @param signal - Cancels the browser request.
 * @returns Saved query and complete provider results.
 */
export function savedRun(projectId: ProjectId, runId: RunId, signal: AbortSignal): Promise<SearchRun> {
  const query = new URLSearchParams({ projectId, runId })
  return call(`${HISTORY_PATH}?${query}`, signal)
}
