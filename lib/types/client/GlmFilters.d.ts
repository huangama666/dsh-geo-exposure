import type { PropsLocale } from '@deepseek-ai/dsh-client-ui-slots';
import { type ReactNode } from 'react';
import { type GlmSearchInput } from '../glm-options.ts';
/** Render the GLM-specific options within the search form.
 * @param props - Localized field labels and option names.
 * @returns Engine, date, domain, count, and summary controls.
 */
export declare function GlmFilters({ t, quark }: PropsLocale<'yuanbao-search'> & {
    quark: boolean;
}): ReactNode;
/** Read the enabled GLM form fields into the upstream request.
 * @param query - Trimmed search query.
 * @param read - Reader for text fields.
 * @param intent - Whether to run intent detection before searching.
 * @param quark - Whether the dedicated Quark tab fixes the engine.
 * @returns Search request carrying the applicable filters.
 */
export declare function glmInput(query: string, read: (name: string) => string, intent: boolean, quark: boolean): GlmSearchInput;
