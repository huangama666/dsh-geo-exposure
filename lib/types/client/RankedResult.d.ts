/** Present one normalized result in the current search or a saved run. */
import type { PropsLocale } from '@deepseek-ai/dsh-client-ui-slots';
import type { ReactNode } from 'react';
import type { Provider, SearchResult } from '../types.ts';
/** Render a full result or a compact row in the cross-platform comparison.
 * @param props - Normalized result and search context.
 * @returns A ranked result row.
 */
export declare function RankedResult({ t, result, brand, provider, comparison }: PropsLocale<'yuanbao-search'> & {
    result: SearchResult;
    brand: string;
    provider: Provider;
    comparison?: boolean;
}): ReactNode;
