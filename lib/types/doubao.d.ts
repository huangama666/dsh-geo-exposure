/** Volcengine Doubao Custom transport and result mapping. */
import { type DoubaoSearchInput } from './doubao-options.ts';
import { type ProviderKeyStore } from './provider-access.ts';
/** Resolve the search fields sent to the provider.
 * @param value - Decoded search request.
 * @returns Validated provider input, or undefined when the request is invalid.
 */
export declare function resolveDoubaoInput(value: unknown): DoubaoSearchInput | undefined;
/** Create the Doubao Custom routes and saved API key.
 * @param fetchUpstream - Fetch transport for the official Volcengine endpoint.
 * @param keys - Durable key storage.
 * @param timeoutMs - Deadline including the upstream response body.
 * @returns Owner-only settings and search handlers plus activation disposal.
 */
export declare function createDoubaoRoutes(fetchUpstream: typeof fetch, keys: ProviderKeyStore, timeoutMs: number): {
    settings: (this: void, request: Request) => Promise<Response>;
    search: (request: Request) => Promise<Response>;
    dispose: (this: void) => void;
};
