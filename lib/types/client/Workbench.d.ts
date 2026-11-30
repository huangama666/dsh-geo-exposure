import type { PropsLocale, PropsRuntime } from '@deepseek-ai/dsh-client-ui-slots';
import { type ReactNode } from 'react';
/** Render the sidebar icon at the GEO interface's common size.
 * @param props - Slot presentation props.
 * @returns Product search glyph.
 */
export declare function SidebarIcon(_props: PropsRuntime<'sidebar.panellist'>): ReactNode;
/** Render one search workspace with the latest successful result set.
 * @param props - Copy supplied by the main slot.
 * @returns Search form, metrics, and ranked source list.
 */
export declare function Workbench({ t }: PropsLocale<'yuanbao-search'>): ReactNode;
