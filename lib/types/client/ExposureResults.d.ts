import type { PropsLocale } from '@deepseek-ai/dsh-client-ui-slots';
import { type ReactNode } from 'react';
import type { ResultGroup } from '../types.ts';
/** Present exposure metrics, rank comparisons, top sources, and the original results.
 * @param props - Query, tracked brand and provider results from the Host.
 * @returns A comparison view that also supports single-provider history.
 */
export declare function ExposureResults({ t, query, brand, groups, matchTerm, officialDomains }: PropsLocale<'yuanbao-search'> & {
    query: string;
    brand: string;
    groups: ResultGroup[];
    matchTerm?: string;
    officialDomains: readonly string[];
}): ReactNode;
