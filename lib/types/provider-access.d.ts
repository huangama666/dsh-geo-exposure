/** Per-provider credential access, request deadline, and cancellation. */
import type { SearchError } from './types.ts';
/** Read JSON within the search provider response size limit.
 * @param response - Upstream HTTP response.
 * @returns Parsed JSON, or undefined for a missing or oversized body.
 */
export declare function readProviderJson(response: Response): Promise<unknown>;
/** Read object fields from JSON while rejecting arrays and primitives.
 * @param value - Parsed JSON value.
 * @returns Named object fields, or an empty object for other values.
 */
export declare function record(value: unknown): Record<string, unknown>;
/** Read a text field.
 * @param value - Provider metadata value.
 * @returns Provider text, or an empty string when missing or malformed.
 */
export declare function string(value: unknown): string;
/** Normalize a provider link for display or page fetch.
 * @param value - Provider or caller URL.
 * @returns A normalized HTTP(S) URL without embedded credentials, or an empty string.
 */
export declare function publicUrl(value: unknown): string;
/** Validate a provider score on its native scale.
 * @param value - Provider score.
 * @param max - Inclusive upper bound.
 * @returns A finite score within the inclusive bounds, or undefined.
 */
export declare function score(value: unknown, max: number): number | undefined;
/** Return uncached JSON from an owner-only route.
 * @param body - JSON response fields.
 * @param status - HTTP status, defaulting to 200.
 * @returns The uncached response.
 */
export declare function reply(body: object, status?: number): Response;
/** Return a stable error code without exposing upstream error text.
 * @param error - Localizable failure code.
 * @param status - HTTP status.
 * @param requestId - Optional sanitized provider request identifier.
 * @returns The uncached error response.
 */
export declare function failure(error: SearchError, status: number, requestId?: string): Response;
/** Decode the JSON body of an authenticated search route request.
 * @param request - Buffered Host request.
 * @returns The decoded body, or undefined for a missing or invalid JSON request.
 */
export declare function readJsonBody(request: Request): Promise<unknown>;
/** Durable storage for a provider key. */
export interface ProviderKeyStore {
    /** Read the current key for one operation. */
    read: () => Promise<string | undefined>;
    /** Commit a replacement or clear the key when passed null. */
    write: (key: string | null) => Promise<void>;
}
/** Create credential and request handlers for a single provider.
 * @param fetchUpstream - Fetch transport.
 * @param timeoutMs - Deadline covering headers and body.
 * @param keys - Durable key storage for this provider.
 * @param options - Provider-specific key validation and optional endpoint-scoped Harness account access.
 * @returns The settings route, request runner, and activation disposer.
 */
export declare function createProviderAccess(fetchUpstream: typeof fetch, timeoutMs: number, keys: ProviderKeyStore, options?: {
    account?: {
        searchEndpoint: string;
        resolveToken: (endpoint: string) => Promise<string | undefined>;
    };
    validKey?: (key: string) => boolean;
}): {
    settings(this: void, request: Request): Promise<Response>;
    run<Input extends object>(this: void, request: Request, endpoint: string, parse: (body: unknown) => Input | undefined, respond: (response: Response, key: string, input: Input) => Promise<Response>): Promise<Response>;
    dispose(this: void): void;
};
