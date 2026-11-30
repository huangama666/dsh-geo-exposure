/** Request fields shared by the Doubao Custom form and Host. */
/** Maximum Unicode characters in one Doubao query. */
export declare const DOUBAO_QUERY_LIMIT = 100;
/** Custom result caps for webpage and image searches. */
export declare const DOUBAO_COUNT_LIMITS: {
    readonly web: 50;
    readonly image: 5;
};
/** Relative publication windows accepted by the API. */
export declare const DOUBAO_WINDOWS: readonly ["OneDay", "OneWeek", "OneMonth", "OneYear"];
/** Industry restrictions accepted by the API. */
export declare const DOUBAO_INDUSTRIES: readonly ["finance", "game", "health", "gov"];
/** Provider image shape values. */
export declare const DOUBAO_IMAGE_SHAPES: readonly ["横长方形", "竖长方形", "方形"];
/** Limits on explicit domain filters. */
export declare const DOUBAO_DOMAIN_LIMITS: {
    readonly Sites: 20;
    readonly BlockHosts: 5;
};
/** Site restrictions use complete hostnames separated by pipes. */
export interface DoubaoWebFilters {
    NeedContent?: boolean;
    NeedUrl?: boolean;
    Sites?: string;
    BlockHosts?: string;
    AuthInfoLevel?: 0 | 1;
    IcpHostOnly?: boolean;
}
/** Image bounds are inclusive pixel dimensions. */
export interface DoubaoImageFilters {
    ImageWidthMin?: number;
    ImageWidthMax?: number;
    ImageHeightMin?: number;
    ImageHeightMax?: number;
    ImageShapes?: Array<typeof DOUBAO_IMAGE_SHAPES[number]>;
}
type SharedSearch = {
    Query: string;
    Count?: number;
    QueryControl?: {
        QueryRewrite: boolean;
    };
};
/** Custom searches accept different filters for webpages and images. */
export type DoubaoSearchInput = SharedSearch & ({
    SearchType: 'web';
    Filter?: DoubaoWebFilters;
    TimeRange?: string;
    Industry?: typeof DOUBAO_INDUSTRIES[number];
    ContentFormats?: 'text' | 'markdown';
} | {
    SearchType: 'image';
    Filter?: DoubaoImageFilters;
});
/** Check full domain names without accepting URLs or wildcard patterns.
 * @param value - Pipe-separated domains.
 * @param limit - Maximum allowed domains in this filter.
 * @returns Whether the value can be sent as a domain filter.
 */
export declare function validDoubaoDomains(value: string, limit: number): boolean;
/** Check a relative window or an inclusive range of real calendar dates.
 * @param value - Custom publication filter value.
 * @returns Whether the API supports the requested window.
 */
export declare function validDoubaoTimeRange(value: string): boolean;
export {};
