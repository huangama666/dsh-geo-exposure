/** Search fields shared by the Baidu tab and the Qianfan adapter. */
/** The API counts Han characters twice within this search limit. */
export declare const BAIDU_QUERY_LIMIT = 72;
/** Search editions exposed by the Qianfan endpoint. */
export declare const BAIDU_EDITIONS: readonly ["standard", "turbo", "pro"];
/** Per-resource limits for a single search. */
export declare const BAIDU_RESOURCE_LIMITS: {
    readonly web: 50;
    readonly video: 10;
    readonly image: 30;
    readonly aladdin: 5;
};
/** Relative publication windows. */
export declare const BAIDU_RECENCY: readonly ["week", "month", "semiyear", "year"];
/** Content regions available in Turbo. */
export declare const BAIDU_REGIONS: readonly ["domestic", "abroad", "auto"];
/** Qianfan codes for image filters. */
export declare const BAIDU_IMAGE_FILTERS: {
    readonly size: readonly [4, 5, 6, 7];
    readonly ratio: readonly [1, 2, 3, 4, 5];
    readonly format: readonly [2, 3, 4, 5, 6];
};
/** Resource types with independent result limits. */
export type BaiduResource = keyof typeof BAIDU_RESOURCE_LIMITS;
/** Search options from the form. The Host forwards only fields allowed by the edition. */
export interface BaiduSearchInput {
    query: string;
    edition: typeof BAIDU_EDITIONS[number];
    counts: Partial<Record<BaiduResource, number>>;
    recency?: typeof BAIDU_RECENCY[number];
    dates?: {
        start: string;
        end: string;
    };
    sites?: string[];
    blocked?: string[];
    city?: string;
    region?: typeof BAIDU_REGIONS[number];
    safe?: boolean;
    rewrite?: boolean;
    deep?: boolean;
    chunks?: number;
    configId?: string;
    image?: {
        size?: number;
        ratio?: number;
        format?: number;
        simi_threshold?: number;
    };
}
/** Calculate the documented search input length.
 * @param query - Search text.
 * @returns Number of characters counting Han characters as two.
 */
export declare function baiduQueryLength(query: string): number;
