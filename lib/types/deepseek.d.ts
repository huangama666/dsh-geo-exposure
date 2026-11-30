/** DeepSeek's direct Search and Fetch endpoints for the exposure workbench. */
import { type ProviderKeyStore } from './provider-access.ts';
import type { DeepSeekSearchInput } from './types.ts';
/** Resolve the search fields sent to the provider.
 * @param value - Decoded search request.
 * @returns Validated provider input, or undefined when the request is invalid.
 */
export declare function resolveDeepSeekInput(value: unknown): DeepSeekSearchInput | undefined;
/** Create handlers for a plugin-local DeepSeek credential and its two capabilities.
 * @param fetchUpstream - Fetch transport for official DeepSeek endpoints.
 * @param keys - Durable key storage.
 * @param timeoutMs - Deadline for each upstream request.
 * @param resolveToken - Optional Harness login resolver for the exact DeepSeek endpoint.
 * @returns Owner-only settings, search, page fetch, and disposal handlers.
 */
export declare function createDeepSeekRoutes(fetchUpstream: typeof fetch, keys: ProviderKeyStore, timeoutMs: number, resolveToken?: (endpoint: string) => Promise<string | undefined>): {
    settings: (this: void, request: Request) => Promise<Response>;
    dispose: (this: void) => void;
    search: (request: Request) => Promise<Response>;
    page: (request: Request) => Promise<Response>;
};
