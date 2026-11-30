/** SearchPro transport and the plugin activation's private credential. */
import { type ProviderKeyStore } from './provider-access.ts';
import type { SearchInput } from './types.ts';
/** Result counts accepted by SearchPro. */
export declare const YUANBAO_COUNTS: readonly [10, 20, 30, 40, 50];
/** Resolve the search fields sent to the provider.
 * @param value - Decoded search request.
 * @returns Validated provider input, or undefined when the request is invalid.
 */
export declare function resolveYuanbaoInput(value: unknown): SearchInput | undefined;
/** Create SearchPro handlers for one plugin activation.
 * @param fetchUpstream - Fetch implementation used for the fixed Tencent endpoint.
 * @param keys - Durable key storage.
 * @param timeoutMs - Deadline for reading the complete upstream response.
 * @returns Route handlers and a disposer that aborts pending searches.
 */
export declare function createSearchRoutes(fetchUpstream: typeof fetch, keys: ProviderKeyStore, timeoutMs?: number): {
    settings: (this: void, request: Request) => Promise<Response>;
    search: (request: Request) => Promise<Response>;
    dispose: (this: void) => void;
};
