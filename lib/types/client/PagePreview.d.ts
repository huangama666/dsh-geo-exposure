import type { PropsLocale } from '@deepseek-ai/dsh-client-ui-slots';
import { type ReactNode } from 'react';
/** Render a per-result fetch action, reusing its response while the result remains mounted.
 * @param props - Result URL and localized copy.
 * @returns A fetch action and text preview.
 */
export declare function PagePreview({ t, url }: PropsLocale<'yuanbao-search'> & {
    url: string;
}): ReactNode;
