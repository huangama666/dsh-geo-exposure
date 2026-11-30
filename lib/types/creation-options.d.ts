/** Shared text limits and request fields for keyword creation. */
import type { Branded } from '@deepseek-ai/dsh-brand';
import type { ProjectId } from './types.ts';
export declare const CREATION_LIMITS: {
    readonly seed: 80;
    readonly term: 140;
    readonly question: 300;
    readonly intent: 160;
    readonly material: 1500;
    readonly title: 180;
    readonly summary: 800;
    readonly body: 16000;
};
/** Supported keyword counts for each expansion. */
export declare const CREATION_COUNTS: {
    readonly min: 1;
    readonly max: 20;
    readonly default: 5;
};
/** A long-tail search term and its matching question and intent. */
export interface KeywordCandidate {
    term: string;
    question: string;
    intent: string;
}
/** Identifier of an adopted keyword within a GEO project. */
export type KeywordId = Branded<'GeoKeywordId'>;
/** A keyword saved in a project's library. */
export interface SavedKeyword extends KeywordCandidate {
    id: KeywordId;
}
/** An editable article title, summary, and Markdown body. */
export interface KeywordArticle {
    title: string;
    summary: string;
    body: string;
}
/** Opt in to streamed draft fragments followed by a validated final article. */
export declare const DRAFT_STREAM_TYPE = "application/x-ndjson";
/** Editable fields that the model emits incrementally. */
export declare const draftTextFields: readonly ["summary", "body"];
/** Terminal failure codes sent once the draft response has started. */
export declare const draftStreamErrors: readonly ["creationModelMissing", "creationFailed", "creationOutputInvalid", "creationTimeout", "cancelled"];
/** A draft preview update or terminal response. Only the article frame is ready to edit. */
export type DraftStreamFrame = {
    readonly type: 'delta';
    readonly field: typeof draftTextFields[number];
    readonly text: string;
} | {
    readonly type: 'reset';
} | {
    readonly type: 'article';
    readonly article: KeywordArticle;
} | {
    readonly type: 'error';
    readonly error: typeof draftStreamErrors[number];
};
/** Editable editorial decisions; brand placement and evidence gaps are not source facts. */
export interface KeywordAnalysis {
    audience: string;
    intent: string;
    question: string;
    title: string;
    outline: string;
    brandContent: string;
    evidenceGaps: string;
}
/** Wire and editor limits for each analysis field. */
export declare const ANALYSIS_LIMITS: {
    readonly audience: 800;
    readonly intent: 800;
    readonly question: 800;
    readonly title: 180;
    readonly outline: 4000;
    readonly brandContent: 1500;
    readonly evidenceGaps: 1500;
};
/** Exactly one source: a project-owned keyword or a phrase entered directly. */
export type CreationSubject = {
    projectId: ProjectId;
    material: string;
} & ({
    keywordId: KeywordId;
    term?: never;
} | {
    term: string;
    keywordId?: never;
});
/** Expansion, editable analysis, drafting, or the original combined article operation. */
export type CreationInput = {
    kind: 'expand';
    seed: string;
    count: number;
} | ({
    kind: 'analyze';
} & CreationSubject) | ({
    kind: 'draft';
    analysis: KeywordAnalysis;
} & CreationSubject) | {
    kind: 'article';
    projectId: ProjectId;
    keywordId: KeywordId;
    material: string;
};
/** Validate a model-produced or user-edited plan at JSON boundaries.
 * @param value - Untrusted analysis object.
 * @returns A complete bounded plan, or undefined when a field is missing or invalid.
 */
export declare function resolveAnalysis(value: unknown): KeywordAnalysis | undefined;
/** Read a bounded, trimmed text field.
 * @param value - Untrusted field value.
 * @param limit - Maximum UTF-16 length of the trimmed value.
 * @returns The trimmed text, or undefined if the type or length is invalid.
 */
export declare function creationText(value: unknown, limit: number): string | undefined;
/** Validate the complete article from the model or the Host response.
 * @param value - Untrusted article fields.
 * @returns Bounded, nonempty article fields or undefined for an incomplete result.
 */
export declare function resolveArticle(value: unknown): KeywordArticle | undefined;
/** Validate model and browser keyword records consistently.
 * @param value - Untrusted candidate record.
 * @returns The complete candidate or undefined.
 */
export declare function resolveKeyword(value: unknown): KeywordCandidate | undefined;
/** Compare equivalent forms of a keyword for deduplication.
 * @param term - Validated keyword text.
 * @returns Normalized text for equality checks.
 */
export declare function keywordKey(term: string): string;
