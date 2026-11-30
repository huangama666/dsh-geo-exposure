/** Shared text limits and request fields for keyword creation. */
import type { Branded } from '@deepseek-ai/dsh-brand'
import type { ProjectId } from './types.ts'

export const CREATION_LIMITS = { seed: 80, term: 140, question: 300, intent: 160, material: 1500,
  title: 180, summary: 800, body: 16000 } as const

/** Supported keyword counts for each expansion. */
export const CREATION_COUNTS = { min: 1, max: 20, default: 5 } as const

/** A long-tail search term and its matching question and intent. */
export interface KeywordCandidate {
  term: string
  question: string
  intent: string
}

/** Identifier of an adopted keyword within a GEO project. */
export type KeywordId = Branded<'GeoKeywordId'>

/** A keyword saved in a project's library. */
export interface SavedKeyword extends KeywordCandidate {
  id: KeywordId
}

/** An editable article title, summary, and Markdown body. */
export interface KeywordArticle {
  title: string
  summary: string
  body: string
}

/** Opt in to streamed draft fragments followed by a validated final article. */
export const DRAFT_STREAM_TYPE = 'application/x-ndjson'

/** Editable fields that the model emits incrementally. */
export const draftTextFields = ['summary', 'body'] as const

/** Terminal failure codes sent once the draft response has started. */
export const draftStreamErrors = ['creationModelMissing', 'creationFailed', 'creationOutputInvalid', 'creationTimeout', 'cancelled'] as const

/** A draft preview update or terminal response. Only the article frame is ready to edit. */
export type DraftStreamFrame = { readonly type: 'delta'; readonly field: typeof draftTextFields[number]; readonly text: string }
  | { readonly type: 'reset' }
  | { readonly type: 'article'; readonly article: KeywordArticle }
  | { readonly type: 'error'; readonly error: typeof draftStreamErrors[number] }

/** Editable editorial decisions; brand placement and evidence gaps are not source facts. */
export interface KeywordAnalysis {
  audience: string
  intent: string
  question: string
  title: string
  outline: string
  brandContent: string
  evidenceGaps: string
}

/** Wire and editor limits for each analysis field. */
export const ANALYSIS_LIMITS = { audience: 800, intent: 800, question: 800, title: 180, outline: 4000,
  brandContent: 1500, evidenceGaps: 1500 } as const satisfies Record<keyof KeywordAnalysis, number>

/** Exactly one source: a project-owned keyword or a phrase entered directly. */
export type CreationSubject = { projectId: ProjectId; material: string }
  & ({ keywordId: KeywordId; term?: never } | { term: string; keywordId?: never })

/** Expansion, editable analysis, drafting, or the original combined article operation. */
export type CreationInput = { kind: 'expand'; seed: string; count: number }
  | ({ kind: 'analyze' } & CreationSubject)
  | ({ kind: 'draft'; analysis: KeywordAnalysis } & CreationSubject)
  | { kind: 'article'; projectId: ProjectId; keywordId: KeywordId; material: string }

/** Validate a model-produced or user-edited plan at JSON boundaries.
 * @param value - Untrusted analysis object.
 * @returns A complete bounded plan, or undefined when a field is missing or invalid.
 */
export function resolveAnalysis(value: unknown): KeywordAnalysis | undefined {
  if (!value || typeof value !== 'object') return undefined
  const field = (key: keyof KeywordAnalysis): string | undefined => {
    if (!(key in value)) return undefined
    return creationText(Reflect.get(value, key), ANALYSIS_LIMITS[key])
  }
  const audience = field('audience'), intent = field('intent'), question = field('question'), title = field('title')
  const outline = field('outline'), brandContent = field('brandContent'), evidenceGaps = field('evidenceGaps')
  return audience && intent && question && title && outline && brandContent && evidenceGaps
    ? { audience, intent, question, title, outline, brandContent, evidenceGaps } : undefined
}

/** Read a bounded, trimmed text field.
 * @param value - Untrusted field value.
 * @param limit - Maximum UTF-16 length of the trimmed value.
 * @returns The trimmed text, or undefined if the type or length is invalid.
 */
export function creationText(value: unknown, limit: number): string | undefined {
  if (typeof value !== 'string') return undefined
  const text = value.trim()
  return text.length <= limit ? text : undefined
}

/** Validate the complete article from the model or the Host response.
 * @param value - Untrusted article fields.
 * @returns Bounded, nonempty article fields or undefined for an incomplete result.
 */
export function resolveArticle(value: unknown): KeywordArticle | undefined {
  if (!value || typeof value !== 'object' || !('title' in value) || !('summary' in value) || !('body' in value)) return
  const title = creationText(value.title, CREATION_LIMITS.title)
  const summary = creationText(value.summary, CREATION_LIMITS.summary)
  const body = creationText(value.body, CREATION_LIMITS.body)
  if (title && summary && body) return { title, summary, body }
}

/** Validate model and browser keyword records consistently.
 * @param value - Untrusted candidate record.
 * @returns The complete candidate or undefined.
 */
export function resolveKeyword(value: unknown): KeywordCandidate | undefined {
  if (!value || typeof value !== 'object' || !('term' in value) || !('question' in value) || !('intent' in value)) return undefined
  const term = creationText(value.term, CREATION_LIMITS.term)
  const question = creationText(value.question, CREATION_LIMITS.question)
  const intent = creationText(value.intent, CREATION_LIMITS.intent)
  return term && question && intent ? { term, question, intent } : undefined
}

/** Compare equivalent forms of a keyword for deduplication.
 * @param term - Validated keyword text.
 * @returns Normalized text for equality checks.
 */
export function keywordKey(term: string): string {
  return term.normalize('NFKC').toLowerCase().replace(/\s+/g, ' ')
}
