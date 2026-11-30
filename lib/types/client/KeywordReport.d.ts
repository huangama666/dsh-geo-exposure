import type { PropsLocale } from '@deepseek-ai/dsh-client-ui-slots';
import { type ReactNode } from 'react';
import type { GeoProject } from '../types.ts';
type Locale = PropsLocale<'yuanbao-search'>;
/** Show the latest comparable keyword samples and their underlying daily platform outcomes.
 * @param props - Project, localized copy and revision of searches completed in this view.
 * @returns Keyword filters, overview, and the selected sample's trend.
 */
export declare function KeywordReport({ t, project, revision }: Locale & {
    project: GeoProject;
    revision: number;
}): ReactNode;
export {};
