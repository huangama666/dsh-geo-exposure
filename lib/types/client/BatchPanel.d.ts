import type { PropsLocale } from '@deepseek-ai/dsh-client-ui-slots';
import { type ReactNode } from 'react';
import type { GeoProject } from '../types.ts';
/** Render common search inputs and the completed provider comparison.
 * @param props - Active project and history refresh callback.
 * @returns All-platform search panel.
 */
export declare function BatchPanel({ t, project, onSearchEnd }: PropsLocale<'yuanbao-search'> & {
    project: GeoProject;
    onSearchEnd: () => void;
}): ReactNode;
