import { type CredentialProvider } from './types.ts';
type SearchHandler = (request: Request) => Promise<Response>;
type PublicationWindow = {
    start: string;
    end: string;
};
type BatchInput = {
    query: string;
    count: number;
    publishedWithin: '' | 'oneYear';
    dates?: PublicationWindow;
};
/** Resolve the filters and dates for a batch of searches.
 * @param value - Decoded workbench request.
 * @returns Validated search parameters or undefined if invalid.
 */
export declare function resolveBatchInput(value: unknown): BatchInput | undefined;
/** Build an authenticated batch handler from the activation's existing search handlers.
 * @param handlers - Search routes sharing the plugin's saved keys and request deadlines.
 * @returns A POST handler returning seven entries in a fixed order with an independent results array in each.
 */
export declare function createBatchSearch(handlers: Readonly<Record<CredentialProvider, SearchHandler>>): (request: Request, resolved?: BatchInput) => Promise<Response>;
export {};
