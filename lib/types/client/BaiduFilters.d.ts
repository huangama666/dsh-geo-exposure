import type { PropsLocale } from '@deepseek-ai/dsh-client-ui-slots';
import { type ReactNode } from 'react';
import { type BaiduSearchInput } from '../baidu-options.ts';
/** Localized names for mixed Baidu search result types. */
export declare const baiduResourceLabels: {
    readonly web: "web";
    readonly video: "baiduVideo";
    readonly image: "doubaoImages";
    readonly aladdin: "baiduAladdin";
};
/** Render Qianfan's search options and show only controls supported by the selected edition.
 * @param props - Localized field labels.
 * @returns Edition, content type, and search filter controls.
 */
export declare function BaiduFilters({ t }: PropsLocale<'yuanbao-search'>): ReactNode;
/** Read the enabled Baidu form options for Host validation.
 * @param query - Search text.
 * @param read - Reader for trimmed field values.
 * @param fields - Submitted checkbox and input fields.
 * @returns Options for the selected edition.
 */
export declare function baiduInput(query: string, read: (name: string) => string, fields: FormData): BaiduSearchInput;
