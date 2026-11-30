import type { PropsLocale } from '@deepseek-ai/dsh-client-ui-slots';
import { type ReactNode } from 'react';
import type { ProjectId } from '../types.ts';
/** Render the model-backed keyword and draft editor for one open project.
 * @param props - Localized GEO workbench copy and active project.
 * @returns Keyword candidates, authoring actions, and the active article editor.
 */
export declare function KeywordCreation({ t, projectId, view, keywordPanel, articlePanel, onOpenArticle }: PropsLocale<'yuanbao-search'> & {
    projectId: ProjectId;
    view: 'creation' | 'article' | undefined;
    keywordPanel: {
        id: string;
        labelledBy: string;
    };
    articlePanel: {
        id: string;
        labelledBy: string;
    };
    onOpenArticle: () => void;
}): ReactNode;
