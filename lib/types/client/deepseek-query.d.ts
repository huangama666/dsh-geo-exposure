/** Convert the DeepSeek form's optional filters to Search API query operators. */
declare const formatters: {
    includeSites: (input: string) => string | undefined;
    excludeSites: (input: string) => string | undefined;
    excludeWords: (input: string) => string | undefined;
    languages: (input: string) => string | undefined;
    excludePhrases: (input: string) => string | undefined;
    exactPhrases: (input: string) => string | undefined;
    after: (input: string) => string | undefined;
    before: (input: string) => string | undefined;
};
/** Search filters represented as editable form text. */
export type DeepSeekFilter = keyof typeof formatters;
/** Raw text for the filters the user has edited. */
export type DeepSeekFilters = Partial<Record<DeepSeekFilter, string>>;
/** The composed request query or the first filter with invalid input. */
export type DeepSeekQuery = {
    query: string;
    invalidField?: never;
} | {
    query?: never;
    invalidField: DeepSeekFilter;
};
/** Append formatted operators while preserving any syntax in the keyword field.
 * @param keywords - The main search field, including any manually entered operators.
 * @param filters - Optional filters entered in the form.
 * @returns The query to preview and submit, or the field that needs correction.
 */
export declare function buildDeepSeekQuery(keywords: string, filters: DeepSeekFilters): DeepSeekQuery;
export {};
