/** BigModel Web Search transport and result mapping for the GLM tab. */
import { type GlmSearchInput } from './glm-options.ts';
import { type ProviderKeyStore } from './provider-access.ts';
/** Resolve the search fields sent to the provider.
 * @param value - Decoded search request.
 * @returns Validated provider input, or undefined when the request is invalid.
 */
export declare function resolveGlmInput(value: unknown): GlmSearchInput | undefined;
/** Create the GLM credential and search routes for one plugin activation.
 * @param fetchUpstream - Fetch transport for the official BigModel endpoint.
 * @param keys - Durable key storage.
 * @param timeoutMs - Deadline for the complete upstream request.
 * @returns Owner-only settings, search, and disposal handlers.
 */
export declare function createGlmRoutes(fetchUpstream: typeof fetch, keys: ProviderKeyStore, timeoutMs: number): {
    settings: (this: void, request: Request) => Promise<Response>;
    search: (request: Request) => Promise<Response>;
    dispose: (this: void) => void;
};
