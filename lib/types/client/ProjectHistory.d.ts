import type { PropsLocale } from '@deepseek-ai/dsh-client-ui-slots';
import { type ReactNode } from 'react';
import { type GeoProject } from '../types.ts';
/** Manage projects and open search history from the workbench header.
 * @param props - Current project and navigation callbacks.
 * @returns Project controls, editors, and deletion confirmation.
 */
export declare function ProjectMenu({ t, project, selectProject, updateProject, historyOpen, toggleHistory }: PropsLocale<'yuanbao-search'> & {
    project: GeoProject;
    selectProject: (project: GeoProject) => void;
    updateProject: (project: GeoProject) => void;
    historyOpen: boolean;
    toggleHistory: () => void;
}): ReactNode;
/** List project searches and open a saved response without sending another search.
 * @param props - Project and revision of completed searches in this view.
 * @returns History list or the selected run.
 */
export declare function ProjectHistory({ t, project, revision }: PropsLocale<'yuanbao-search'> & {
    project: GeoProject;
    revision: number;
}): ReactNode;
