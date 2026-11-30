import type { PropsLocale } from '@deepseek-ai/dsh-client-ui-slots';
import { type ReactNode } from 'react';
import type { DeepSeekFilter, DeepSeekFilters as FilterValues, DeepSeekQuery } from './deepseek-query.ts';
type Props = PropsLocale<'yuanbao-search'> & {
    values: FilterValues;
    change: (name: DeepSeekFilter, value: string) => void;
    composed: DeepSeekQuery;
    limit: number;
    length: number;
};
/** Render optional search filters, validation and the composed query.
 * @param props - Draft values, update callback and composition result.
 * @returns The search filters within the owning search form.
 */
export declare function DeepSeekFilters({ t, values, change, composed, limit, length }: Props): ReactNode;
export {};
