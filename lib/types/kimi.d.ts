/** Moonshot's standalone Kimi Basic search transport and result mapping. */
import { type ProviderKeyStore } from './provider-access.ts';
import type { KimiSearchInput } from './types.ts';
/** Maximum result count accepted by Kimi Basic. */
export declare const KIMI_MAX_COUNT = 20;
/** Resolve the search fields sent to the provider.
 * @param value - Decoded search request.
 * @returns Validated provider input, or undefined when the request is invalid.
 */
export declare function resolveKimiInput(value: unknown): KimiSearchInput | undefined;
/** Create the Kimi Basic routes and saved API key.
 * @param fetchUpstream - Fetch transport for the official Moonshot endpoint.
 * @param keys - Durable key storage.
 * @param timeoutMs - Deadline covering upstream headers and body.
 * @returns Owner-only settings and search handlers plus activation disposal.
 */
export declare function createKimiRoutes(fetchUpstream: typeof fetch, keys: ProviderKeyStore, timeoutMs: number): {
    settings: (this: void, request: Request) => Promise<Response>;
    search: (request: Request) => Promise<Response>;
    dispose: (this: void) => void;
};
