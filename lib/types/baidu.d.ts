import { type ProviderKeyStore } from './provider-access.ts';
/** Resolve the search fields sent to the provider.
 * @param value - Decoded search request.
 * @returns Validated provider input, or undefined when the request is invalid.
 */
export declare function resolveBaiduInput(value: unknown): {
    search_filter?: {
        range?: {
            page_time: {
                gte: unknown;
                lte: unknown;
            };
        };
        match?: {
            site: string[] | undefined;
            image: {
                size: 7 | 5 | 4 | 6 | undefined;
                ratio: 1 | 5 | 3 | 2 | 4 | undefined;
                format: 5 | 3 | 2 | 4 | 6 | undefined;
                simi_threshold: number | undefined;
            } | undefined;
        };
    };
    query_policy?: {
        query_plan_type?: string;
        enable_rewrite: unknown;
    };
    safe_search?: {} | null;
    chunks_per_doc?: {} | null;
    config_id?: string;
    geo?: {
        city: string[];
    };
    block_websites?: string[];
    search_recency_filter?: "week" | "month" | "semiyear" | "year";
    compliance_scene?: "domestic" | "abroad" | "auto";
    messages: {
        role: string;
        content: string;
    }[];
    search_source: string;
    edition: "standard" | "turbo" | "pro";
    resource_type_filter: {
        type: string;
        top_k: number;
    }[];
} | undefined;
/** Create the Baidu search and key routes for one activation.
 * @param fetchUpstream - Transport to Qianfan's official search endpoint.
 * @param keys - Durable key storage.
 * @param timeoutMs - Deadline covering upstream headers and body.
 * @returns Authenticated handlers and the activation disposer.
 */
export declare function createBaiduRoutes(fetchUpstream: typeof fetch, keys: ProviderKeyStore, timeoutMs: number): {
    settings: (this: void, request: Request) => Promise<Response>;
    search: (request: Request) => Promise<Response>;
    dispose: (this: void) => void;
};
