import { type KeywordId, type SavedKeyword } from './creation-options.ts';
import { type ProjectId, type SearchScope } from './types.ts';
type Handler = (request: Request) => Promise<Response>;
/** Open history lazily and use one transaction per write.
 * @param profile - Directory of the active Harness profile.
 * @param warn - Report a database error to the Host log.
 * @returns Project, library, and history routes, a search wrapper, and a disposer.
 */
export declare function createHistory(profile: string, warn: (error: unknown) => void): {
    findKeyword(projectId: ProjectId, keywordId: KeywordId): SavedKeyword | undefined;
    keywords(request: Request): Promise<Response>;
    projects(request: Request): Promise<Response>;
    analytics(request: Request): Promise<Response>;
    history(request: Request): Promise<Response>;
    wrap<Input extends object>(scope: SearchScope, handler: (request: Request, input?: Input) => Promise<Response>, resolveInput: (value: unknown) => Input | undefined): Handler;
    dispose(): void;
};
export {};
