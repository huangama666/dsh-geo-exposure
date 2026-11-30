/** Mount the GEO exposure providers and credential routes on the authenticated Harness Host. */
import type { Context } from '@deepseek-ai/cordis';
import z from '@deepseek-ai/schemastery';
/** Loader entry identity. */
export declare const name = "yuanbao-search";
/** Host service owning authenticated API requests. */
export declare const inject: string[];
/** Deployment options for the search providers. */
export interface Config {
    /** Deadline in milliseconds for each search or page fetch, including the upstream response body. */
    timeoutMs: number;
    /** Deadline in milliseconds for one keyword expansion or article completion. */
    creationTimeoutMs: number;
}
/** Validate the upstream deadline at plugin load. */
export declare const Config: z<Schemastery.ObjectS<NoInfer<{
    timeoutMs: z<number, number, "defined">;
    creationTimeoutMs: z<number, number, "defined">;
}>>, Schemastery.ObjectT<NoInfer<{
    timeoutMs: z<number, number, "defined">;
    creationTimeoutMs: z<number, number, "defined">;
}>>, "plain">;
/** Register owner-only routes using the GEO credentials database.
 * @param ctx - Host context owning the API routes.
 * @param config - Validated request deadlines.
 */
export declare function apply(ctx: Context, config: Config): void;
