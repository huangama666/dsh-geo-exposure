/** Identify a search platform with its original brand mark and localized name. */
import type { PropsLocale } from '@deepseek-ai/dsh-client-ui-slots';
import type { ReactNode } from 'react';
import type { Provider } from '../types.ts';
/** Identify a platform in a compact search result or history row.
 * @param props - Provider and locale for the visible name.
 * @returns The platform mark with its accessible name.
 */
export declare function ProviderLogo({ t, provider }: PropsLocale<'yuanbao-search'> & {
    provider: Provider;
}): ReactNode;
