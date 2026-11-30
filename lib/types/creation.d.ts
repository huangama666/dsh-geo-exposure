import type { Context } from '@deepseek-ai/cordis';
import { type KeywordId, type SavedKeyword } from './creation-options.ts';
import type { ProjectId } from './types.ts';
type FindKeyword = (projectId: ProjectId, keywordId: KeywordId) => SavedKeyword | undefined;
/** Handle one authenticated creation request.
 * @param ctx - Plugin context with optional Harness model services.
 * @param request - Buffered owner request.
 * @param findKeyword - Lookup limited to the request's project and saved keyword ID.
 * @param lifetime - Aborted when the plugin is unloaded.
 * @param timeoutMs - Maximum time for the complete operation, including both legacy article stages.
 * @param trackStream - Tracks generation and disposal after streaming headers have been sent.
 * @returns Validated JSON output or a stream with a terminal article or failure frame.
 */
export declare function createContent(ctx: Context, request: Request, findKeyword: FindKeyword, lifetime: AbortSignal, timeoutMs: number, trackStream: (completion: Promise<void>) => void): Promise<Response>;
export {};
