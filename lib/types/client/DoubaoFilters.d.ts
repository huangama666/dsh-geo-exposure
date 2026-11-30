import type { PropsLocale } from '@deepseek-ai/dsh-client-ui-slots';
import { type ReactNode } from 'react';
import { type DoubaoSearchInput } from '../doubao-options.ts';
/** Render the filters supported by the selected Doubao search type.
 * @param props - Localized search controls.
 * @returns Fields for the active search type.
 */
export declare function DoubaoFilters({ t }: PropsLocale<'yuanbao-search'>): ReactNode;
/** Translate the active fields into the Custom API request.
 * @param Query - Trimmed query text.
 * @param read - Reader for trimmed input values.
 * @param fields - Submitted form fields.
 * @returns A request or undefined for invalid domains, dates or image dimensions.
 */
export declare function doubaoInput(Query: string, read: (name: string) => string, fields: FormData): DoubaoSearchInput | undefined;
